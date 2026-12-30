import json
import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from services.database import db_session, row_to_dict, utc_now_iso
from utils.auth import RequestUser, ensure_patient_access, get_current_user

router = APIRouter(prefix="/api/patients", tags=["Patients & History"])


class PatientCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=1)
    age: Optional[int] = Field(None, ge=0, le=130)
    gender: Optional[str] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    blood_group: Optional[str] = None
    allergies: Optional[str] = None


class PatientUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    age: Optional[int] = Field(None, ge=0, le=130)
    gender: Optional[str] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    blood_group: Optional[str] = None
    allergies: Optional[str] = None


class PatientLinkRequest(BaseModel):
    invite_code: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None


class ShareAccessRequest(BaseModel):
    doctor_user_id: str = Field(..., min_length=1)
    access_role: str = Field(default="collaborator")


@router.get("/summary/dashboard")
def get_dashboard_summary(user: RequestUser = Depends(get_current_user)):
    """Return real live database counts for the Home dashboard (zero hardcoded demo numbers)."""
    with db_session() as conn:
        if user.role == "patient":
            patient_rows = conn.execute(
                "SELECT id FROM patients WHERE linked_user_id = ?",
                (user.user_id,),
            ).fetchall()
        else:
            patient_rows = conn.execute(
                """
                SELECT DISTINCT p.id FROM patients p
                LEFT JOIN doctor_patient_access dpa ON dpa.patient_id = p.id
                WHERE p.created_by = ? OR dpa.doctor_user_id = ?
                """,
                (user.user_id, user.user_id),
            ).fetchall()

        patient_ids = [r["id"] for r in patient_rows]
        if not patient_ids:
            return {
                "patients_count": 0,
                "consultations_total": 0,
                "approved_count": 0,
                "drafts_count": 0,
                "reports_count": 0,
                "attention_flags_count": 0,
                "weekly_bars": [0, 0, 0, 0, 0],
            }

        placeholders = ",".join("?" for _ in patient_ids)
        consultations_total = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM consultations WHERE patient_id IN ({placeholders})",
            patient_ids,
        ).fetchone()["cnt"]
        approved_count = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM consultations WHERE patient_id IN ({placeholders}) AND status = 'approved'",
            patient_ids,
        ).fetchone()["cnt"]
        drafts_count = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM consultations WHERE patient_id IN ({placeholders}) AND status IN ('draft', 'awaiting_review', 'pending', 'processing')",
            patient_ids,
        ).fetchone()["cnt"]
        reports_count = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM medical_reports WHERE patient_id IN ({placeholders})",
            patient_ids,
        ).fetchone()["cnt"]

        # Count distinct (patient_id, normalized_name) whose latest reading is low/high
        metric_rows = conn.execute(
            f"""
            SELECT patient_id, normalized_name, flag_status, measured_at, created_at
            FROM medical_metrics
            WHERE patient_id IN ({placeholders})
            ORDER BY measured_at ASC, created_at ASC
            """,
            patient_ids,
        ).fetchall()
        latest_flags = {}
        for m in metric_rows:
            latest_flags[(m["patient_id"], m["normalized_name"])] = m["flag_status"]
        attention_flags_count = sum(1 for v in latest_flags.values() if v in ("low", "high"))

    return {
        "patients_count": len(patient_ids),
        "consultations_total": consultations_total,
        "approved_count": approved_count,
        "drafts_count": drafts_count,
        "reports_count": reports_count,
        "attention_flags_count": attention_flags_count,
        "weekly_bars": [
            reports_count,
            drafts_count,
            approved_count,
            consultations_total,
            attention_flags_count,
        ],
    }


@router.get("")
def list_patients(
    search: Optional[str] = Query(default=None),
    user: RequestUser = Depends(get_current_user),
):
    with db_session() as conn:
        if user.role == "patient":
            rows = conn.execute(
                "SELECT * FROM patients WHERE linked_user_id = ? ORDER BY updated_at DESC",
                (user.user_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT DISTINCT p.* FROM patients p
                LEFT JOIN doctor_patient_access dpa ON dpa.patient_id = p.id
                WHERE p.created_by = ? OR dpa.doctor_user_id = ?
                ORDER BY p.updated_at DESC
                """,
                (user.user_id, user.user_id),
            ).fetchall()

        patients = []
        for r in rows:
            p = row_to_dict(r)
            pid = p["id"]
            latest_metric = conn.execute(
                """
                SELECT normalized_name, value, unit, flag_status, measured_at
                FROM medical_metrics
                WHERE patient_id = ?
                ORDER BY measured_at DESC, created_at DESC
                LIMIT 1
                """,
                (pid,),
            ).fetchone()
            latest_report = conn.execute(
                """
                SELECT document_type, uploader_role, report_date
                FROM medical_reports
                WHERE patient_id = ?
                ORDER BY report_date DESC, created_at DESC
                LIMIT 1
                """,
                (pid,),
            ).fetchone()
            draft_cnt = conn.execute(
                "SELECT COUNT(*) AS cnt FROM consultations WHERE patient_id = ? AND status IN ('draft', 'awaiting_review', 'pending', 'processing')",
                (pid,),
            ).fetchone()["cnt"]
            approved_cnt = conn.execute(
                "SELECT COUNT(*) AS cnt FROM consultations WHERE patient_id = ? AND status = 'approved'",
                (pid,),
            ).fetchone()["cnt"]
            flagged_cnt = conn.execute(
                """
                SELECT COUNT(*) AS cnt FROM (
                    SELECT normalized_name, flag_status
                    FROM medical_metrics
                    WHERE patient_id = ?
                    GROUP BY normalized_name
                    HAVING flag_status IN ('low', 'high')
                )
                """,
                (pid,),
            ).fetchone()["cnt"]

            p["latest_metric"] = row_to_dict(latest_metric)
            p["latest_report"] = row_to_dict(latest_report)
            p["drafts_count"] = draft_cnt
            p["approved_count"] = approved_cnt
            p["flagged_count"] = flagged_cnt
            patients.append(p)

    if search:
        s = search.lower().strip()
        patients = [
            p for p in patients
            if s in (p.get("full_name") or "").lower()
            or s in (p.get("id") or "").lower()
            or s in (p.get("email") or "").lower()
            or s in (p.get("phone") or "").lower()
        ]
    return {"patients": patients, "count": len(patients)}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreateRequest,
    user: RequestUser = Depends(get_current_user),
):
    if user.role != "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only doctors can create patient profiles.",
        )

    patient_id = f"PAT-{uuid.uuid4().hex[:5].upper()}"
    invite_code = f"INV-{uuid.uuid4().hex[:6].upper()}"
    now = utc_now_iso()

    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO patients (
                id, full_name, age, gender, height_cm, weight_kg, email, phone,
                blood_group, allergies, invite_code, linked_user_id, created_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
            """,
            (
                patient_id,
                payload.full_name.strip(),
                payload.age,
                payload.gender,
                payload.height_cm,
                payload.weight_kg,
                payload.email,
                payload.phone,
                payload.blood_group,
                payload.allergies,
                invite_code,
                user.user_id,
                now,
                now,
            ),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO doctor_patient_access (id, doctor_user_id, patient_id, access_role, granted_at)
            VALUES (?, ?, ?, 'primary', ?)
            """,
            (f"dpa_{uuid.uuid4().hex[:10]}", user.user_id, patient_id, now),
        )
        created = row_to_dict(conn.execute("SELECT * FROM patients WHERE id = ?", (patient_id,)).fetchone())

    return {"patient": created}


@router.post("/link")
def link_patient_account(
    payload: PatientLinkRequest,
    user: RequestUser = Depends(get_current_user),
):
    """Link an authenticated user account to an existing patient profile via invite_code, email, or phone."""
    if not any([payload.invite_code, payload.email, payload.phone]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide invite_code, email, or phone to link a patient profile.",
        )

    with db_session() as conn:
        row = None
        if payload.invite_code:
            row = conn.execute(
                "SELECT * FROM patients WHERE UPPER(invite_code) = UPPER(?)",
                (payload.invite_code.strip(),),
            ).fetchone()
        elif payload.email:
            row = conn.execute(
                "SELECT * FROM patients WHERE LOWER(email) = LOWER(?)",
                (payload.email.strip(),),
            ).fetchone()
        elif payload.phone:
            row = conn.execute(
                "SELECT * FROM patients WHERE phone = ?",
                (payload.phone.strip(),),
            ).fetchone()

        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Matching patient profile not found.")

        now = utc_now_iso()
        conn.execute(
            "UPDATE patients SET linked_user_id = ?, updated_at = ? WHERE id = ?",
            (user.user_id, now, row["id"]),
        )
        updated = row_to_dict(conn.execute("SELECT * FROM patients WHERE id = ?", (row["id"],)).fetchone())

    return {"linked": True, "patient": updated}


@router.get("/{patient_id}")
def get_patient(
    patient_id: str,
    user: RequestUser = Depends(get_current_user),
):
    patient = ensure_patient_access(user, patient_id)
    with db_session() as conn:
        care_team = [
            row_to_dict(r)
            for r in conn.execute(
                "SELECT doctor_user_id, access_role, granted_at FROM doctor_patient_access WHERE patient_id = ?",
                (patient_id,),
            ).fetchall()
        ]
    return {"patient": patient, "care_team": care_team}


@router.patch("/{patient_id}")
def update_patient(
    patient_id: str,
    payload: PatientUpdateRequest,
    user: RequestUser = Depends(get_current_user),
):
    if user.role != "doctor":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only doctors can update patient profiles.")
    ensure_patient_access(user, patient_id)

    updates = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if not updates:
        return get_patient(patient_id, user)

    updates["updated_at"] = utc_now_iso()
    set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
    values = list(updates.values()) + [patient_id]

    with db_session() as conn:
        conn.execute(f"UPDATE patients SET {set_clause} WHERE id = ?", values)
        updated = row_to_dict(conn.execute("SELECT * FROM patients WHERE id = ?", (patient_id,)).fetchone())
    return {"patient": updated}


@router.post("/{patient_id}/share")
def share_patient_access(
    patient_id: str,
    payload: ShareAccessRequest,
    user: RequestUser = Depends(get_current_user),
):
    """Allow an authorized doctor to grant another doctor longitudinal access to this patient."""
    if user.role != "doctor":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only doctors can share patient access.")
    ensure_patient_access(user, patient_id)

    now = utc_now_iso()
    with db_session() as conn:
        conn.execute(
            """
            INSERT OR IGNORE INTO doctor_patient_access (id, doctor_user_id, patient_id, access_role, granted_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (f"dpa_{uuid.uuid4().hex[:10]}", payload.doctor_user_id.strip(), patient_id, payload.access_role, now),
        )
    return {"shared": True, "patient_id": patient_id, "doctor_user_id": payload.doctor_user_id}


@router.get("/{patient_id}/history")
def get_patient_history(
    patient_id: str,
    include_drafts: bool = Query(default=False),
    user: RequestUser = Depends(get_current_user),
):
    """
    Chronological longitudinal medical history strictly scoped to patient_id.
    Patients only see approved consultations and medical reports.
    """
    patient = ensure_patient_access(user, patient_id)
    allow_drafts = include_drafts and user.role == "doctor"

    with db_session() as conn:
        if allow_drafts:
            con_rows = conn.execute(
                "SELECT * FROM consultations WHERE patient_id = ? ORDER BY created_at DESC",
                (patient_id,),
            ).fetchall()
        else:
            con_rows = conn.execute(
                "SELECT * FROM consultations WHERE patient_id = ? AND status = 'approved' ORDER BY created_at DESC",
                (patient_id,),
            ).fetchall()

        rep_rows = conn.execute(
            "SELECT * FROM medical_reports WHERE patient_id = ? ORDER BY report_date DESC, created_at DESC",
            (patient_id,),
        ).fetchall()

    timeline: List[dict] = []

    for r in con_rows:
        item = row_to_dict(r)
        try:
            structured = json.loads(item["structured_json"] or "{}")
        except Exception:
            structured = {}
        timeline.append(
            {
                "record_type": "consultation",
                "id": item["id"],
                "patient_id": patient_id,
                "status": item["status"],
                "date": (item.get("approved_at") or item["created_at"])[:10],
                "timestamp": item.get("approved_at") or item["created_at"],
                "title": "Doctor Consultation" if item["status"] == "approved" else "Consultation Draft (Unapproved)",
                "clinical_view": item["clinical_notes"] or item["clinical_summary"],
                "patient_view": item["patient_summary"],
                "structured_data": structured,
            }
        )

    for r in rep_rows:
        item = row_to_dict(r)
        try:
            structured = json.loads(item["structured_json"] or "{}")
        except Exception:
            structured = {}
        timeline.append(
            {
                "record_type": "report",
                "id": item["id"],
                "patient_id": patient_id,
                "status": item["status"],
                "uploader_role": item["uploader_role"],
                "document_type": item["document_type"],
                "storage_url": item["storage_url"],
                "date": item["report_date"],
                "timestamp": item["created_at"],
                "title": item["filename"],
                "clinical_view": item["clinical_summary"],
                "patient_view": item["patient_summary"],
                "structured_data": structured,
            }
        )

    timeline.sort(key=lambda x: (x["date"], x["timestamp"]), reverse=True)

    return {
        "patient_id": patient_id,
        "patient_name": patient["full_name"],
        "total_records": len(timeline),
        "timeline": timeline,
    }
