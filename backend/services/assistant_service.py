import json
import os
import uuid
from typing import Any, Dict, List, Tuple

from services.analytics_service import compute_patient_analytics
from services.database import db_session, row_to_dict, utc_now_iso
from utils.env_loader import load_env

try:
    import groq
    HAS_GROQ = True
except ImportError:
    HAS_GROQ = False


def detect_intent(question: str) -> str:
    q = (question or "").lower()
    if any(k in q for k in ["hemoglobin", "haemoglobin", "hb", "hgb", "anemia"]):
        return "hemoglobin"
    if any(k in q for k in ["sugar", "glucose", "fbs", "hba1c", "diabetes", "a1c"]):
        return "blood_sugar"
    if any(k in q for k in ["medicine", "medication", "drug", "prescri", "tablet", "active"]):
        return "medications"
    if any(k in q for k in ["symptom", "pain", "fatigue", "fever", "dizzy", "first reported"]):
        return "symptoms"
    if any(k in q for k in ["change", "since last", "compare", "diff", "improve", "worse"]):
        return "changes"
    if any(k in q for k in ["trend", "history", "over time", "all report", "across"]):
        return "trends"
    if any(k in q for k in ["flag", "abnormal", "high", "low", "alert", "attention"]):
        return "attention_flags"
    return "general"


def _gather_patient_context(patient_id: str) -> Dict[str, Any]:
    with db_session() as conn:
        patient = row_to_dict(
            conn.execute("SELECT * FROM patients WHERE id = ?", (patient_id,)).fetchone()
        )
        consultations = [
            row_to_dict(r)
            for r in conn.execute(
                """
                SELECT * FROM consultations
                WHERE patient_id = ? AND status = 'approved'
                ORDER BY created_at DESC
                """,
                (patient_id,),
            ).fetchall()
        ]
        reports = [
            row_to_dict(r)
            for r in conn.execute(
                """
                SELECT * FROM medical_reports
                WHERE patient_id = ?
                ORDER BY report_date DESC, created_at DESC
                """,
                (patient_id,),
            ).fetchall()
        ]

    analytics = compute_patient_analytics(patient_id)
    return {
        "patient": patient,
        "approved_consultations": consultations,
        "reports": reports,
        "analytics": analytics,
    }


def _build_deterministic_answer(
    question: str,
    intent: str,
    ctx: Dict[str, Any],
    user_role: str,
) -> Tuple[str, List[Dict[str, Any]]]:
    analytics = ctx["analytics"]
    metrics = {m["normalized_name"]: m for m in analytics["metrics"]}
    consultations = ctx["approved_consultations"]
    reports = ctx["reports"]
    patient = ctx["patient"]
    references: List[Dict[str, Any]] = []

    if not patient:
        return "No patient record was found for this request.", []

    if intent == "hemoglobin":
        hb = metrics.get("Hemoglobin")
        if not hb:
            return f"No Hemoglobin readings are recorded yet for {patient['full_name']}.", []
        for p in hb["history"]:
            references.append({"type": "metric", "id": p["report_id"] or p["id"], "date": p["measured_at"], "label": f"Hemoglobin: {p['value']} {p['unit']}"})
        if hb["previous_value"] is not None:
            direction = "increased" if hb["delta"] > 0 else "decreased" if hb["delta"] < 0 else "remained unchanged"
            ans = (
                f"For {patient['full_name']}, Hemoglobin most recently measured {hb['latest_value']} {hb['unit']} "
                f"on {hb['last_measured_at']}, compared to {hb['previous_value']} {hb['unit']} previously "
                f"({direction} by {hb['delta']:+.2f} {hb['unit']}). Current flag: {hb['flag_status']}."
            )
        else:
            ans = (
                f"For {patient['full_name']}, the only recorded Hemoglobin value is {hb['latest_value']} {hb['unit']} "
                f"on {hb['last_measured_at']} (flag: {hb['flag_status']})."
            )
        return ans + " Note: Flags are for clinical review, not diagnoses.", references

    if intent == "blood_sugar":
        sugar = metrics.get("Fasting Blood Sugar") or metrics.get("HbA1c") or metrics.get("Postprandial Blood Sugar")
        if not sugar:
            return f"No blood sugar measurements are recorded yet for {patient['full_name']}.", []
        for p in sugar["history"]:
            references.append({"type": "metric", "id": p["report_id"] or p["id"], "date": p["measured_at"], "label": f"{sugar['normalized_name']}: {p['value']} {p['unit']}"})
        if sugar["previous_value"] is not None:
            ans = (
                f"For {patient['full_name']}, {sugar['normalized_name']} changed from "
                f"{sugar['previous_value']} {sugar['unit']} to {sugar['latest_value']} {sugar['unit']} "
                f"(change: {sugar['delta']:+.2f} {sugar['unit']}, trend: {sugar['trend']}). "
                f"Latest status: {sugar['flag_status']}."
            )
        else:
            ans = (
                f"For {patient['full_name']}, {sugar['normalized_name']} was {sugar['latest_value']} {sugar['unit']} "
                f"on {sugar['last_measured_at']} (status: {sugar['flag_status']})."
            )
        return ans, references

    if intent == "medications":
        meds = []
        for c in consultations:
            try:
                data = json.loads(c["structured_json"] or "{}")
            except Exception:
                data = {}
            for m in data.get("medications", []):
                meds.append((m, c["id"], c["approved_at"] or c["created_at"]))
        if not meds:
            return (
                f"No medications from approved consultations are currently recorded for {patient['full_name']}. "
                "Unapproved drafts are excluded.",
                [],
            )
        lines = []
        for m, cid, dt in meds[:10]:
            label = f"{m.get('name', 'Unknown')} {m.get('dosage') or ''} ({m.get('frequency') or 'as directed'})".strip()
            lines.append(f"• {label}")
            references.append({"type": "consultation", "id": cid, "date": dt[:10], "label": label})
        return "Medications recorded in approved consultations:\n" + "\n".join(lines), references

    if intent == "symptoms":
        sym_items = []
        for c in consultations:
            try:
                data = json.loads(c["structured_json"] or "{}")
            except Exception:
                data = {}
            for s in data.get("symptoms", []):
                sym_items.append((s, c["id"], (c["approved_at"] or c["created_at"])[:10]))
        if not sym_items:
            return f"No symptoms are recorded in approved consultations for {patient['full_name']} yet.", []
        lines = []
        for s, cid, dt in sym_items[:10]:
            desc = f"• {s.get('name')} (reported {dt}" + (f", duration: {s.get('duration')}" if s.get("duration") else "") + ")"
            lines.append(desc)
            references.append({"type": "consultation", "id": cid, "date": dt, "label": s.get("name", "Symptom")})
        return "Symptoms from approved consultations:\n" + "\n".join(lines), references

    if intent in ("changes", "trends", "attention_flags"):
        if not analytics["metrics"]:
            return f"No medical report metrics are recorded yet for {patient['full_name']}.", []
        lines = []
        for m in analytics["metrics"]:
            if m["previous_value"] is not None:
                lines.append(
                    f"• {m['normalized_name']}: {m['previous_value']} → {m['latest_value']} {m['unit']} "
                    f"({m['delta']:+.2f}, {m['trend']}, latest: {m['flag_status']})"
                )
            else:
                lines.append(f"• {m['normalized_name']}: {m['latest_value']} {m['unit']} (single reading, {m['flag_status']})")
            references.append({"type": "analytics", "id": patient_id, "date": m["last_measured_at"], "label": m["normalized_name"]})
        if user_role == "patient":
            prefix = "Here is a summary of your health measurements over time:\n"
        else:
            prefix = f"Deterministic metric trends for {patient['full_name']}:\n"
        return prefix + "\n".join(lines) + "\n\nNote: Attention flags are for clinical review only — not diagnoses.", references

    # General overview grounded strictly in this patient's records
    summary_lines = [
        f"Record overview for {patient['full_name']} ({patient_id}):",
        f"• Approved consultations: {len(consultations)}",
        f"• Medical reports: {len(reports)}",
        f"• Tracked normalized metrics: {analytics['total_metrics_tracked']}",
        f"• Active attention flags: {len(analytics['attention_flags'])}",
    ]
    for r in reports[:3]:
        references.append({"type": "report", "id": r["id"], "date": r["report_date"], "label": r["filename"]})
    for c in consultations[:2]:
        references.append({"type": "consultation", "id": c["id"], "date": (c["approved_at"] or c["created_at"])[:10], "label": "Approved Consultation"})
    if analytics["attention_flags"]:
        summary_lines.append("Attention flags (non-diagnostic):")
        for fl in analytics["attention_flags"][:3]:
            summary_lines.append(f"  - {fl['message']}")
    return "\n".join(summary_lines), references


def _maybe_polish_with_llm(question: str, grounded_facts: str, patient_name: str, user_role: str) -> str:
    """Optionally use Groq LLM strictly constrained to backend-grounded facts."""
    load_env()
    groq_key = os.getenv("GROQ_API_KEY")
    if not groq_key or not HAS_GROQ:
        return grounded_facts
    try:
        client = groq.Groq(api_key=groq_key)
        audience = "a patient (use simple, friendly language)" if user_role == "patient" else "a doctor (concise clinical tone)"
        prompt = (
            f"You are PatientOS AI Assistant answering for {audience}.\n"
            f"Patient context: {patient_name}.\n"
            "STRICT RULES:\n"
            "1. Use ONLY the verified facts below. Never invent numbers, medications, or diagnoses.\n"
            "2. Keep all numeric values exact.\n"
            "3. Never present attention flags as confirmed diagnoses.\n\n"
            f"Verified facts:\n{grounded_facts}\n\n"
            f"User question: {question}"
        )
        res = client.chat.completions.create(
            model="qwen/qwen3.8-27b",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.1,
        )
        content = res.choices[0].message.content.strip()
        return content or grounded_facts
    except Exception:
        return grounded_facts


def ask_patient_assistant(
    user_id: str,
    user_role: str,
    patient_id: str,
    question: str,
) -> Dict[str, Any]:
    intent = detect_intent(question)
    ctx = _gather_patient_context(patient_id)
    grounded_facts, references = _build_deterministic_answer(question, intent, ctx, user_role)
    patient_name = ctx["patient"]["full_name"] if ctx["patient"] else patient_id
    answer = _maybe_polish_with_llm(question, grounded_facts, patient_name, user_role)

    now = utc_now_iso()
    user_msg_id = f"msg_{uuid.uuid4().hex[:10]}"
    asst_msg_id = f"msg_{uuid.uuid4().hex[:10]}"

    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO assistant_messages (id, user_id, patient_id, role, content, intent, references_json, created_at)
            VALUES (?, ?, ?, 'user', ?, ?, '[]', ?)
            """,
            (user_msg_id, user_id, patient_id, question, intent, now),
        )
        conn.execute(
            """
            INSERT INTO assistant_messages (id, user_id, patient_id, role, content, intent, references_json, created_at)
            VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?)
            """,
            (asst_msg_id, user_id, patient_id, answer, intent, json.dumps(references), now),
        )

    return {
        "id": asst_msg_id,
        "patient_id": patient_id,
        "user_id": user_id,
        "intent": intent,
        "answer": answer,
        "references": references,
        "grounded": True,
        "created_at": now,
    }


def get_assistant_history(user_id: str, patient_id: str) -> List[Dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT * FROM assistant_messages
            WHERE user_id = ? AND patient_id = ?
            ORDER BY created_at ASC
            """,
            (user_id, patient_id),
        ).fetchall()
    history = []
    for r in rows:
        item = row_to_dict(r)
        try:
            item["references"] = json.loads(item.pop("references_json") or "[]")
        except Exception:
            item["references"] = []
        history.append(item)
    return history
