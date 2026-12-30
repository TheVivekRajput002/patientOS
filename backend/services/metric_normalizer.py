import re
from typing import Any, Dict, Optional, Tuple

# Standardized medical metric catalog with aliases, default units, and general reference ranges.
# Note: Reference ranges are general adult screening guidance only; attention flags are NOT diagnoses.
METRIC_CATALOG: Dict[str, Dict[str, Any]] = {
    "Hemoglobin": {
        "aliases": ["hb", "hgb", "haemoglobin", "hemoglobin", "hgb level", "hb level"],
        "default_unit": "g/dL",
        "ref_low": 12.0,
        "ref_high": 16.0,
        "description": "Oxygen-carrying protein in red blood cells.",
    },
    "Fasting Blood Sugar": {
        "aliases": ["fbs", "fbg", "fasting glucose", "fasting blood sugar", "fasting blood glucose", "glucose fasting"],
        "default_unit": "mg/dL",
        "ref_low": 70.0,
        "ref_high": 99.0,
        "description": "Blood glucose measured after an overnight fast.",
    },
    "Postprandial Blood Sugar": {
        "aliases": ["ppbs", "pp glucose", "post prandial blood sugar", "postprandial glucose", "2h glucose"],
        "default_unit": "mg/dL",
        "ref_low": 70.0,
        "ref_high": 140.0,
        "description": "Blood glucose measured 2 hours after a meal.",
    },
    "HbA1c": {
        "aliases": ["hba1c", "a1c", "glycated hemoglobin", "glycosylated haemoglobin"],
        "default_unit": "%",
        "ref_low": 4.0,
        "ref_high": 5.6,
        "description": "Average blood sugar control over the past 2–3 months.",
    },
    "WBC Count": {
        "aliases": ["wbc", "tlc", "total leukocyte count", "white blood cells", "white blood cell count"],
        "default_unit": "/uL",
        "ref_low": 4000.0,
        "ref_high": 11000.0,
        "description": "White blood cells involved in immune defense.",
    },
    "RBC Count": {
        "aliases": ["rbc", "red blood cells", "red blood cell count"],
        "default_unit": "M/uL",
        "ref_low": 4.2,
        "ref_high": 5.8,
        "description": "Red blood cells that carry oxygen.",
    },
    "Platelet Count": {
        "aliases": ["platelet", "platelets", "plt", "platelet count"],
        "default_unit": "/uL",
        "ref_low": 150000.0,
        "ref_high": 450000.0,
        "description": "Blood cells that help with clotting.",
    },
    "Total Cholesterol": {
        "aliases": ["total cholesterol", "cholesterol", "tc", "chol"],
        "default_unit": "mg/dL",
        "ref_low": 125.0,
        "ref_high": 200.0,
        "description": "Total cholesterol in the blood.",
    },
    "LDL Cholesterol": {
        "aliases": ["ldl", "ldl cholesterol", "ldl-c", "bad cholesterol"],
        "default_unit": "mg/dL",
        "ref_low": 0.0,
        "ref_high": 100.0,
        "description": "Low-density lipoprotein cholesterol.",
    },
    "HDL Cholesterol": {
        "aliases": ["hdl", "hdl cholesterol", "hdl-c", "good cholesterol"],
        "default_unit": "mg/dL",
        "ref_low": 40.0,
        "ref_high": 90.0,
        "description": "High-density lipoprotein cholesterol.",
    },
    "Triglycerides": {
        "aliases": ["triglycerides", "tg", "trigs"],
        "default_unit": "mg/dL",
        "ref_low": 0.0,
        "ref_high": 150.0,
        "description": "Type of fat found in the blood.",
    },
    "Creatinine": {
        "aliases": ["creatinine", "serum creatinine", "cr", "s. creatinine"],
        "default_unit": "mg/dL",
        "ref_low": 0.6,
        "ref_high": 1.3,
        "description": "Waste product used to estimate kidney function.",
    },
    "TSH": {
        "aliases": ["tsh", "thyroid stimulating hormone"],
        "default_unit": "mIU/L",
        "ref_low": 0.4,
        "ref_high": 4.0,
        "description": "Hormone regulating thyroid activity.",
    },
    "Vitamin D": {
        "aliases": ["vitamin d", "vit d", "25-oh vitamin d", "25-hydroxyvitamin d"],
        "default_unit": "ng/mL",
        "ref_low": 30.0,
        "ref_high": 100.0,
        "description": "Vitamin important for bone and immune health.",
    },
    "Vitamin B12": {
        "aliases": ["vitamin b12", "vit b12", "b12", "cobalamin"],
        "default_unit": "pg/mL",
        "ref_low": 200.0,
        "ref_high": 900.0,
        "description": "Vitamin important for nerves and red blood cells.",
    },
    "Systolic Blood Pressure": {
        "aliases": ["systolic bp", "sbp", "systolic"],
        "default_unit": "mmHg",
        "ref_low": 90.0,
        "ref_high": 120.0,
        "description": "Upper blood pressure reading.",
    },
    "Diastolic Blood Pressure": {
        "aliases": ["diastolic bp", "dbp", "diastolic"],
        "default_unit": "mmHg",
        "ref_low": 60.0,
        "ref_high": 80.0,
        "description": "Lower blood pressure reading.",
    },
}

_ALIAS_TO_CANONICAL: Dict[str, str] = {}
for canonical, meta in METRIC_CATALOG.items():
    _ALIAS_TO_CANONICAL[canonical.lower()] = canonical
    for alias in meta["aliases"]:
        _ALIAS_TO_CANONICAL[alias.lower()] = canonical


def normalize_metric_name(raw_name: str) -> str:
    """Map equivalent medical metric names (e.g. Hb / HGB / Haemoglobin) to a canonical name."""
    cleaned = re.sub(r"\s+", " ", (raw_name or "").strip().lower())
    cleaned = re.sub(r"[:\-\(\)]+$", "", cleaned).strip()
    if cleaned in _ALIAS_TO_CANONICAL:
        return _ALIAS_TO_CANONICAL[cleaned]
    for alias, canonical in _ALIAS_TO_CANONICAL.items():
        if re.search(rf"\b{re.escape(alias)}\b", cleaned):
            return canonical
    return (raw_name or "Unknown Metric").strip().title()


def get_reference_info(normalized_name: str) -> Dict[str, Any]:
    return METRIC_CATALOG.get(normalized_name, {})


def evaluate_metric_flag(
    value: float,
    ref_low: Optional[float],
    ref_high: Optional[float],
) -> Tuple[str, Optional[str]]:
    """
    Evaluate a measurement against reference bounds.
    Returns (flag_status, attention_message). Always non-diagnostic.
    """
    if ref_low is None and ref_high is None:
        return "unknown", None
    if ref_low is not None and value < ref_low:
        return "low", f"Below general reference range ({ref_low}–{ref_high}). For clinical review only — not a diagnosis."
    if ref_high is not None and value > ref_high:
        return "high", f"Above general reference range ({ref_low}–{ref_high}). For clinical review only — not a diagnosis."
    return "normal", None


def normalize_and_evaluate(
    original_name: str,
    value: float,
    unit: Optional[str] = None,
) -> Dict[str, Any]:
    normalized = normalize_metric_name(original_name)
    meta = get_reference_info(normalized)
    ref_low = meta.get("ref_low")
    ref_high = meta.get("ref_high")
    resolved_unit = unit or meta.get("default_unit") or ""
    flag_status, flag_note = evaluate_metric_flag(value, ref_low, ref_high)
    return {
        "original_name": original_name,
        "normalized_name": normalized,
        "value": float(value),
        "unit": resolved_unit,
        "reference_low": ref_low,
        "reference_high": ref_high,
        "flag_status": flag_status,
        "attention_note": flag_note,
    }
