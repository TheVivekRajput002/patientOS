from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from services.assistant_service import ask_patient_assistant, get_assistant_history
from utils.auth import RequestUser, ensure_patient_access, get_current_user

router = APIRouter(prefix="/api/assistant", tags=["AI Patient Assistant"])


class AskQuestionRequest(BaseModel):
    question: str = Field(..., min_length=1, description="Natural-language question scoped to this patient")


@router.get("/{patient_id}/history")
def read_assistant_history(
    patient_id: str,
    user: RequestUser = Depends(get_current_user),
):
    ensure_patient_access(user, patient_id)
    messages = get_assistant_history(user.user_id, patient_id)
    return {"patient_id": patient_id, "messages": messages}


@router.post("/{patient_id}/ask")
def ask_question(
    patient_id: str,
    payload: AskQuestionRequest,
    user: RequestUser = Depends(get_current_user),
):
    ensure_patient_access(user, patient_id)
    q = payload.question.strip()
    if not q:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Question cannot be empty.")
    return ask_patient_assistant(
        user_id=user.user_id,
        user_role=user.role,
        patient_id=patient_id,
        question=q,
    )
