from fastapi import APIRouter, Depends

from services.analytics_service import compute_patient_analytics
from utils.auth import RequestUser, ensure_patient_access, get_current_user

router = APIRouter(prefix="/api/analytics", tags=["Health Analytics (Patient-Scoped)"])


@router.get("/{patient_id}")
def get_patient_analytics(
    patient_id: str,
    user: RequestUser = Depends(get_current_user),
):
    """Return deterministic normalized health metrics, trends, and non-diagnostic attention flags."""
    ensure_patient_access(user, patient_id)
    return compute_patient_analytics(patient_id)
