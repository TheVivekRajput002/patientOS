from typing import Optional
from fastapi import Header, HTTPException, status
from pydantic import BaseModel

from services.database import db_session, row_to_dict


class RequestUser(BaseModel):
    user_id: str
    role: str  # 'doctor' | 'patient'


def get_current_user(
    x_user_id: Optional[str] = Header(default=None, alias="X-User-Id"),
    x_user_role: Optional[str] = Header(default=None, alias="X-User-Role"),
) -> RequestUser:
    """
    Resolve requesting user identity and role.
    Note: Local development accepts X-User-Id / X-User-Role headers defaulting to demo_doctor.
    Production deployment MUST verify Clerk JWT bearer tokens (documented in docs/left_features.md).
    """
    role = (x_user_role or "doctor").lower()
    if role not in ("doctor", "patient"):
        role = "doctor"
    user_id = (x_user_id or ("demo_patient" if role == "patient" else "demo_doctor")).strip()
    return RequestUser(user_id=user_id, role=role)


def ensure_patient_access(user: RequestUser, patient_id: str) -> dict:
    """
    Enforce patient-level authorization boundary.
    - Doctors must exist in doctor_patient_access OR be the patient's creator.
    - Patients can only access a patient record linked to their own user_id.
    """
    with db_session() as conn:
        patient = row_to_dict(
            conn.execute("SELECT * FROM patients WHERE id = ?", (patient_id,)).fetchone()
        )
        if not patient:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Patient '{patient_id}' not found.",
            )

        if user.role == "patient":
            if patient.get("linked_user_id") != user.user_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Patients may only access their own linked medical record.",
                )
            return patient

        # Doctor access check
        access = conn.execute(
            """
            SELECT 1 FROM doctor_patient_access
            WHERE doctor_user_id = ? AND patient_id = ?
            """,
            (user.user_id, patient_id),
        ).fetchone()
        if not access and patient.get("created_by") != user.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to this patient's record.",
            )
        return patient
