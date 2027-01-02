import json
import logging
import os
import re
from typing import Any, Dict, List, Optional

from services.metric_normalizer import normalize_and_evaluate
from utils.env_loader import load_env

logger = logging.getLogger("patientOS.report_extraction")

try:
    import groq
    HAS_GROQ = True
except ImportError:
    HAS_GROQ = False


def classify_document(text: str, filename: str = "") -> str:
    """Classify medical document type from OCR text and filename."""
    combined = f"{filename} {text}".lower()
    if any(k in combined for k in ["widal", "salmonella", "typhi", "enteric fever"]):
        return "Widal Test (Serology)"
    if any(k in combined for k in ["cbc", "complete blood count", "hemoglobin", "haemoglobin", "hgb", "hb:", "hb ", "platelet", "wbc", "rbc"]):
        return "Complete Blood Count (CBC)"
    if any(k in combined for k in ["lipid", "cholesterol", "ldl", "hdl", "triglyceride"]):
        return "Lipid Panel"
    if any(k in combined for k in ["hba1c", "fbs", "ppbs", "fasting glucose", "blood sugar", "diabetes"]):
        return "Diabetes / Glycemic Panel"
    if any(k in combined for k in ["thyroid", "tsh", "t3", "t4"]):
        return "Thyroid Profile"
    if any(k in combined for k in ["liver", "lft", "bilirubin", "sgot", "sgpt", "alt", "ast"]):
        return "Liver Function Test (LFT)"
    if any(k in combined for k in ["creatinine", "kidney", "renal", "urea", "egfr"]):
        return "Renal Function Test (RFT)"
    if any(k in combined for k in ["rx", "prescription", "tablet", "capsule", "dosage", "twice daily"]):
        return "Prescription"
    return "General Medical Report"


# Regex fallback for structured numeric metric extraction from lab OCR text
_METRIC_LINE_PATTERN = re.compile(
    r"(?P<name>"
    r"haemoglobin|hemoglobin|hgb|hb|"
    r"fasting\s+blood\s+sugar|fasting\s+glucose|fbs|fbg|"
    r"postprandial\s+glucose|ppbs|"
    r"hba1c|a1c|"
    r"wbc(?:\s+count)?|tlc|white\s+blood\s+cells?|"
    r"rbc(?:\s+count)?|red\s+blood\s+cells?|"
    r"platelets?(?:\s+count)?|plt|"
    r"total\s+cholesterol|cholesterol|"
    r"ldl(?:\s+cholesterol|\-c)?|"
    r"hdl(?:\s+cholesterol|\-c)?|"
    r"triglycerides?|"
    r"serum\s+creatinine|creatinine|"
    r"tsh|"
    r"vitamin\s+d|vit\s+d|"
    r"vitamin\s+b12|vit\s+b12"
    r")"
    r"[\s:=\-]{1,6}"
    r"(?P<value>\d{1,6}(?:,\d{3})*(?:\.\d+)?)"
    r"\s*(?P<unit>g/dl|mg/dl|%|/ul|m/ul|miu/l|ng/ml|pg/ml|mmhg)?",
    re.IGNORECASE,
)


def extract_metrics_from_text(text: str) -> List[Dict[str, Any]]:
    """Regex fallback: extract and normalize quantitative medical measurements from raw OCR text."""
    results: List[Dict[str, Any]] = []
    seen = set()
    for match in _METRIC_LINE_PATTERN.finditer(text or ""):
        raw_name = match.group("name").strip()
        raw_val = match.group("value").replace(",", "")
        unit = match.group("unit")
        try:
            value = float(raw_val)
        except ValueError:
            continue

        item = normalize_and_evaluate(raw_name, value, unit=unit)
        key = item["normalized_name"]
        if key not in seen:
            seen.add(key)
            results.append(item)
    return results


def _llm_extract_report(raw_text: str, filename: str) -> Optional[Dict[str, Any]]:
    """Use Groq LLM to parse multi-line/tabular OCR medical reports (both numeric & qualitative/titre tests)."""
    load_env()
    groq_key = os.getenv("GROQ_API_KEY")
    if not groq_key or not HAS_GROQ or not (raw_text or "").strip():
        return None

    prompt = f"""You are a medical laboratory report extraction engine.
Parse the following raw OCR text from a medical report (filename: "{filename}").
OCR output often splits test names, colons, and values across multiple lines and may contain minor OCR typos (e.g., "Sabnonella" -> "Salmonella").

Return ONLY a valid JSON object with this exact schema:
{{
  "document_type": "Short descriptive report type, e.g. Widal Test (Serology), Complete Blood Count (CBC), Lipid Panel, Prescription",
  "report_date": "YYYY-MM-DD if explicitly found in the report, else null",
  "numeric_metrics": [
    {{
      "original_name": "Test name as printed (fix obvious OCR typos)",
      "value": 12.5,
      "unit": "g/dL or mg/dL or null"
    }}
  ],
  "findings": [
    {{
      "test_name": "Qualitative or titre test name (e.g. Widal Test, Salmonella typhi O, Salmonella paratyphi AH)",
      "result": "Result value (e.g. Positive, 1:160, Less than 1:20)",
      "reference": "Reference interval if shown (e.g. <= 1:80, Negative) or null",
      "status": "normal | abnormal | positive | negative | info"
    }}
  ],
  "clinical_summary": "Concise 2-3 sentence clinician summary of all extracted results. Never fabricate values not present in the OCR text.",
  "patient_summary": "Simple 2-3 sentence patient-friendly summary without diagnosing."
}}

RULES:
- Extract ALL quantitative numeric lab results into "numeric_metrics" (only pure numbers, not ratios like 1:160).
- Extract ALL qualitative, positive/negative, or titre/ratio results (e.g. Widal 1:160, Positive, Reactive, Trace) into "findings".
- Fix minor OCR spelling errors in test names (e.g. Sabnonella -> Salmonella, Haemoglob1n -> Hemoglobin) while keeping all result values exact.
- Do not invent any test or value not present in the OCR text.

RAW OCR TEXT:
{raw_text[:6000]}
"""

    candidate_models = [
        "openai/gpt-oss-20b",
        "openai/gpt-oss-120b",
        "qwen/qwen3.8-27b",
    ]

    try:
        client = groq.Groq(api_key=groq_key, timeout=20.0)
        for model_name in candidate_models:
            try:
                res = client.chat.completions.create(
                    model=model_name,
                    messages=[{"role": "user", "content": prompt}],
                    response_format={"type": "json_object"},
                    temperature=0.0,
                )
                raw = (res.choices[0].message.content or "").strip()
                raw = re.sub(r"```json\n?|\n?```", "", raw).strip()
                parsed = json.loads(raw)
                if isinstance(parsed, dict):
                    return parsed
            except Exception as err:
                logger.warning(f"Report LLM extraction failed on {model_name}: {err}")
                continue
    except Exception as err:
        logger.warning(f"Report LLM extraction error: {err}")

    return None


def extract_structured_report(
    raw_text: str,
    filename: str,
    report_date: str,
    uploader_role: str,
) -> Dict[str, Any]:
    """
    Full report extraction pipeline:
    1. Try LLM structured extraction (handles tabular/multi-line OCR, typos, numeric metrics & qualitative/titre findings).
    2. Normalize all numeric metrics deterministically via `metric_normalizer`.
    3. Merge/fallback to regex extraction if LLM is unavailable.
    """
    llm_data = _llm_extract_report(raw_text, filename)

    doc_type = (
        (llm_data.get("document_type") or "").strip()
        if llm_data
        else ""
    ) or classify_document(raw_text, filename)

    metrics: List[Dict[str, Any]] = []
    seen = set()

    if llm_data and isinstance(llm_data.get("numeric_metrics"), list):
        for item in llm_data["numeric_metrics"]:
            if not isinstance(item, dict):
                continue
            raw_name = str(item.get("original_name") or "").strip()
            val = item.get("value")
            unit = item.get("unit")
            if not raw_name or val is None:
                continue
            try:
                num_val = float(str(val).replace(",", ""))
            except ValueError:
                continue
            normalized = normalize_and_evaluate(raw_name, num_val, unit=unit)
            key = normalized["normalized_name"]
            if key not in seen:
                seen.add(key)
                metrics.append(normalized)

    # Also run regex fallback and merge any missed standard metrics
    for m in extract_metrics_from_text(raw_text):
        if m["normalized_name"] not in seen:
            seen.add(m["normalized_name"])
            metrics.append(m)

    findings: List[Dict[str, Any]] = []
    if llm_data and isinstance(llm_data.get("findings"), list):
        for f in llm_data["findings"]:
            if not isinstance(f, dict):
                continue
            tname = str(f.get("test_name") or "").strip()
            res_val = str(f.get("result") or "").strip()
            if not tname or not res_val:
                continue
            findings.append({
                "test_name": tname,
                "result": res_val,
                "reference": f.get("reference") or None,
                "status": str(f.get("status") or "info").lower(),
            })

    if llm_data and llm_data.get("clinical_summary"):
        clinical_summary = str(llm_data["clinical_summary"]).strip()
        patient_summary = str(llm_data.get("patient_summary") or clinical_summary).strip()
        summaries = {
            "clinical_summary": clinical_summary,
            "patient_summary": patient_summary,
        }
    else:
        summaries = build_report_summaries(doc_type, metrics, report_date, uploader_role)

    return {
        "document_type": doc_type,
        "metrics": metrics,
        "findings": findings,
        "clinical_summary": summaries["clinical_summary"],
        "patient_summary": summaries["patient_summary"],
    }


def build_report_summaries(
    document_type: str,
    metrics: List[Dict[str, Any]],
    report_date: str,
    uploader_role: str,
) -> Dict[str, str]:
    """
    Deterministic fallback summary generator when LLM is unavailable.
    """
    source_label = "patient-uploaded" if uploader_role == "patient-uploaded" else "doctor-uploaded"
    if not metrics:
        return {
            "clinical_summary": (
                f"{document_type} ({report_date}, {source_label}). "
                "No quantitative lab metrics were automatically parsed; please review raw OCR text."
            ),
            "patient_summary": (
                f"Your {document_type} from {report_date} has been saved to your health record. "
                "No automatic numbers were extracted, so your doctor can review the original text with you."
            ),
        }

    clinical_parts = []
    patient_parts = []
    flagged = []

    for m in metrics:
        flag = m.get("flag_status", "unknown")
        unit = m.get("unit", "")
        clinical_parts.append(f"{m['normalized_name']}: {m['value']} {unit} [{flag}]")
        if flag == "low":
            flagged.append(f"{m['normalized_name']} ({m['value']} {unit}) is below the usual range")
        elif flag == "high":
            flagged.append(f"{m['normalized_name']} ({m['value']} {unit}) is above the usual range")
        else:
            patient_parts.append(f"{m['normalized_name']} is {m['value']} {unit}")

    clinical_summary = (
        f"{document_type} ({report_date}, {source_label}). "
        + "; ".join(clinical_parts)
        + ". Note: Flags are for clinical review only, not diagnoses."
    )

    if flagged:
        patient_summary = (
            f"Your {document_type} from {report_date} was saved. "
            f"Values to review with your doctor: {', '.join(flagged)}. "
        )
        if patient_parts:
            patient_summary += f"Other recorded values: {', '.join(patient_parts)}. "
        patient_summary += "These highlights are informational and not a medical diagnosis."
    else:
        patient_summary = (
            f"Your {document_type} from {report_date} was saved. "
            f"Recorded values: {', '.join(patient_parts)}. "
            "All parsed values appear within general reference ranges."
        )

    return {
        "clinical_summary": clinical_summary,
        "patient_summary": patient_summary,
    }
