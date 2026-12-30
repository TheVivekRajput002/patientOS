from collections import defaultdict
from typing import Any, Dict, List

from services.database import db_session, row_to_dict
from services.metric_normalizer import get_reference_info


NON_DIAGNOSTIC_DISCLAIMER = (
    "Attention flags highlight potentially abnormal or changing measurements for clinical review only. "
    "They are not confirmed diagnoses."
)


def compute_patient_analytics(patient_id: str) -> Dict[str, Any]:
    """
    Deterministic backend health metric aggregation and trend calculation.
    All numerical comparisons are computed here — never by an LLM.
    """
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT * FROM medical_metrics
            WHERE patient_id = ?
            ORDER BY measured_at ASC, created_at ASC
            """,
            (patient_id,),
        ).fetchall()

    grouped: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for row in rows:
        item = row_to_dict(row)
        grouped[item["normalized_name"]].append(item)

    metrics_summary: List[Dict[str, Any]] = []
    attention_flags: List[Dict[str, Any]] = []

    for metric_name, points in sorted(grouped.items()):
        latest = points[-1]
        previous = points[-2] if len(points) >= 2 else None
        ref_info = get_reference_info(metric_name)

        delta = None
        percent_change = None
        trend = "single_reading"

        if previous is not None:
            delta = round(latest["value"] - previous["value"], 3)
            if previous["value"] != 0:
                percent_change = round((delta / abs(previous["value"])) * 100, 1)
            if delta > 0:
                trend = "increasing"
            elif delta < 0:
                trend = "decreasing"
            else:
                trend = "stable"

        history_points = [
            {
                "id": p["id"],
                "report_id": p["report_id"],
                "original_name": p["original_name"],
                "value": p["value"],
                "unit": p["unit"],
                "measured_at": p["measured_at"],
                "flag_status": p["flag_status"],
                "corrected_by": p["corrected_by"],
            }
            for p in points
        ]

        summary_item = {
            "normalized_name": metric_name,
            "description": ref_info.get("description", ""),
            "latest_value": latest["value"],
            "previous_value": previous["value"] if previous else None,
            "unit": latest["unit"] or ref_info.get("default_unit", ""),
            "reference_low": latest["reference_low"] if latest["reference_low"] is not None else ref_info.get("ref_low"),
            "reference_high": latest["reference_high"] if latest["reference_high"] is not None else ref_info.get("ref_high"),
            "delta": delta,
            "percent_change": percent_change,
            "trend": trend,
            "flag_status": latest["flag_status"],
            "last_measured_at": latest["measured_at"],
            "readings_count": len(points),
            "history": history_points,
        }
        metrics_summary.append(summary_item)

        if latest["flag_status"] in ("low", "high"):
            ref_range = (
                f"{summary_item['reference_low']}–{summary_item['reference_high']} {summary_item['unit']}"
                if summary_item["reference_low"] is not None and summary_item["reference_high"] is not None
                else "configured reference range"
            )
            attention_flags.append(
                {
                    "metric_name": metric_name,
                    "flag_type": latest["flag_status"],
                    "latest_value": latest["value"],
                    "unit": summary_item["unit"],
                    "measured_at": latest["measured_at"],
                    "delta": delta,
                    "message": (
                        f"{metric_name} is {latest['flag_status']} at {latest['value']} {summary_item['unit']} "
                        f"(reference: {ref_range})."
                    ),
                    "disclaimer": NON_DIAGNOSTIC_DISCLAIMER,
                }
            )
        elif percent_change is not None and abs(percent_change) >= 20.0:
            attention_flags.append(
                {
                    "metric_name": metric_name,
                    "flag_type": "notable_change",
                    "latest_value": latest["value"],
                    "unit": summary_item["unit"],
                    "measured_at": latest["measured_at"],
                    "delta": delta,
                    "message": (
                        f"{metric_name} changed by {percent_change:+.1f}% "
                        f"({previous['value']} → {latest['value']} {summary_item['unit']})."
                    ),
                    "disclaimer": NON_DIAGNOSTIC_DISCLAIMER,
                }
            )

    return {
        "patient_id": patient_id,
        "total_metrics_tracked": len(metrics_summary),
        "total_readings": len(rows),
        "disclaimer": NON_DIAGNOSTIC_DISCLAIMER,
        "attention_flags": attention_flags,
        "metrics": metrics_summary,
    }
