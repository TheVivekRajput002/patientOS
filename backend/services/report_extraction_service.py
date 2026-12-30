import re
from typing import Any, Dict, List

from services.metric_normalizer import normalize_and_evaluate


def classify_document(text: str, filename: str = "") -> str:
    """Classify medical document type from OCR text and filename."""
    combined = f"{filename} {text}".lower()
    if any(k in combined for k in ["cbc", "complete blood count", "hemoglobin", "haemoglobin", "hgb", "hb:", "hb ", "platelet", "wbc", "rbc"]):
        return "Complete Blood Count (CBC)"
    if any(k in combined for k in ["lipid", "cholesterol", "ldl", "hdl", "triglyceride"]):
        return "Lipid Panel"
    if any(k in combined for k in ["hba1c", "fbs", "ppbs", "fasting glucose", "blood sugar", "diabetes"]):
        return "Diabetes / Glycemic Panel"
    if any(k in combined for k in ["thyroid", "tsh", "t3", "t4"]):
        return "Thyroid Profile"
    if any(k in combined for k in ["rx", "prescription", "tablet", "capsule", "dosage", "twice daily"]):
        return "Prescription"
    if any(k in combined for k in ["creatinine", "kidney", "renal", "urea", "egfr"]):
        return "Renal Function Test (RFT)"
    return "General Medical Report"


# Regex patterns for structured numeric metric extraction from lab OCR text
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
    """Extract and normalize quantitative medical measurements from raw OCR text."""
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


def build_report_summaries(
    document_type: str,
    metrics: List[Dict[str, Any]],
    report_date: str,
    uploader_role: str,
) -> Dict[str, str]:
    """
    Generate dual-view summaries persisted in the database:
    - clinical_summary: Doctor View
    - patient_summary: Simplified Patient View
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
