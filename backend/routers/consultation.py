import json
import logging
from typing import Optional
from fastapi import APIRouter, Depends, File, UploadFile, Form, HTTPException, status
from schemas.consultation import (
    ApproveConsultationRequest,
    ConsultationAnalysisResponse,
    TranscribeTextRequest
)
from services.consultation_analysis_service import consultation_analysis_service
from services.database import create_notification, db_session, row_to_dict, utc_now_iso
from services.transcription_service import transcription_service
from utils.auth import RequestUser, ensure_patient_access, get_current_user

logger = logging.getLogger("patientOS.router.consultation")
router = APIRouter(prefix="/api/consultation", tags=["Consultation AI"])


def _save_consultation_draft(analysis: ConsultationAnalysisResponse, doctor_user_id: str) -> None:
    """Persist consultation strictly as an unapproved 'draft' linked to patient_id."""
    if not analysis.patient_id or not analysis.consultation_id:
        return
    now = utc_now_iso()
    structured = {
        "patient_details": analysis.patient_details.model_dump(),
        "chief_complaints": analysis.chief_complaints,
        "symptoms": [s.model_dump() for s in analysis.symptoms],
        "diagnoses": [d.model_dump() for d in analysis.diagnoses],
        "medications": [m.model_dump() for m in analysis.medications],
        "follow_up": analysis.follow_up.model_dump(),
        "uncertainties": analysis.uncertainties,
        "completeness_prompts": [c.model_dump() for c in analysis.completeness_prompts],
    }
    with db_session() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO consultations (
                id, patient_id, doctor_user_id, status, audio_filename, audio_duration_seconds,
                raw_transcript, structured_json, clinical_notes, clinical_summary, patient_summary,
                approved_at, approved_by, created_at, updated_at
            ) VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
            """,
            (
                analysis.consultation_id,
                analysis.patient_id,
                doctor_user_id,
                analysis.audio_filename,
                analysis.audio_duration_seconds,
                analysis.raw_transcript,
                json.dumps(structured),
                analysis.clinical_notes,
                analysis.summary,
                analysis.patient_summary,
                now,
                now,
            ),
        )


@router.get("/health")
def consultation_health():
    """
    Check health status of the Audio Consultation & Clinical Analysis service.
    """
    return {
        "status": "active",
        "service": "Consultation Transcribe & AI Analysis Engine",
        "stt_engine": "Multi-Provider (Whisper/SpeechRecognition)",
        "nlp_engine": "PatientOS Clinical Intelligence Engine"
    }


@router.post("/stt")
async def transcribe_audio_only(
    file: UploadFile = File(...),
    patient_id: Optional[str] = Form(None, description="Target associated Patient ID"),
    user: RequestUser = Depends(get_current_user),
):
    """
    Speech-to-text only endpoint. Transcribes consultation audio and returns the raw transcript
    so the clinician can review/edit typos or translation errors before running clinical AI extraction.
    Does not save a draft.
    """
    if user.role != "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only doctors can record or transcribe consultations."
        )
    if patient_id:
        ensure_patient_access(user, patient_id)
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio file must have a valid filename."
        )

    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio file is empty."
        )

    mime_type = file.content_type or "audio/wav"
    filename = file.filename
    logger.info(f"STT-only audio upload: {filename} ({len(audio_bytes)} bytes, mime: {mime_type})")

    transcript_text, duration_seconds = transcription_service.transcribe(
        audio_bytes=audio_bytes,
        filename=filename,
        mime_type=mime_type
    )
    if not transcript_text:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No clear speech detected in the recording. Please check that your microphone is unmuted and try again."
        )

    return {
        "success": True,
        "patient_id": patient_id,
        "raw_transcript": transcript_text,
        "audio_filename": filename,
        "audio_duration_seconds": duration_seconds,
    }


@router.post("/transcribe", response_model=ConsultationAnalysisResponse)
async def transcribe_and_analyze_consultation_audio(
    file: UploadFile = File(...),
    patient_id: Optional[str] = Form(None, description="Target associated Patient ID"),
    user: RequestUser = Depends(get_current_user),
):
    """
    Upload a doctor-patient consultation audio file (.wav, .mp3, .webm, .m4a, .ogg).
    Generates an unapproved consultation draft (requires explicit doctor approval to finalize).
    """
    if user.role != "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only doctors can record or submit consultations."
        )
    if patient_id:
        ensure_patient_access(user, patient_id)
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio file must have a valid filename."
        )

    try:
        audio_bytes = await file.read()
        if not audio_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded audio file is empty."
            )

        mime_type = file.content_type or "audio/wav"
        filename = file.filename

        logger.info(f"Processing audio upload: {filename} ({len(audio_bytes)} bytes, mime: {mime_type})")

        # Step 1: Perform Audio Speech-to-Text Transcription
        transcript_text, duration_seconds = transcription_service.transcribe(
            audio_bytes=audio_bytes,
            filename=filename,
            mime_type=mime_type
        )

        if not transcript_text:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No clear speech detected in the recording. Please check that your microphone is unmuted and try again."
            )

        # Step 2: Perform AI Clinical Structuring & Analysis
        analysis_response = consultation_analysis_service.analyze_transcript(
            transcript_text=transcript_text,
            patient_id=patient_id,
            audio_filename=filename,
            audio_duration_seconds=duration_seconds
        )

        _save_consultation_draft(analysis_response, user.user_id)
        return analysis_response

    except HTTPException:
        raise
    except Exception as err:
        logger.error(f"Error processing consultation audio: {err}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error transcribing and analyzing consultation audio: {str(err)}"
        )


@router.post("/analyze", response_model=ConsultationAnalysisResponse)
def analyze_consultation_transcript_text(
    request: TranscribeTextRequest,
    user: RequestUser = Depends(get_current_user),
):
    """
    Submit raw doctor-patient consultation text transcript directly for AI Clinical Analysis.
    Generates an unapproved consultation draft (requires explicit doctor approval to finalize).
    """
    if user.role != "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only doctors can analyze consultations."
        )
    if request.patient_id:
        ensure_patient_access(user, request.patient_id)
    if not request.transcript_text or not request.transcript_text.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Transcript text cannot be empty."
        )

    try:
        analysis_response = consultation_analysis_service.analyze_transcript(
            transcript_text=request.transcript_text.strip(),
            patient_id=request.patient_id
        )
        _save_consultation_draft(analysis_response, user.user_id)
        return analysis_response
    except Exception as err:
        logger.error(f"Error analyzing transcript text: {err}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error analyzing consultation transcript text: {str(err)}"
        )


@router.get("/{consultation_id}")
def get_consultation(
    consultation_id: str,
    user: RequestUser = Depends(get_current_user),
):
    with db_session() as conn:
        row = row_to_dict(
            conn.execute("SELECT * FROM consultations WHERE id = ?", (consultation_id,)).fetchone()
        )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consultation not found.")
    ensure_patient_access(user, row["patient_id"])
    if user.role == "patient" and row["status"] != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unapproved consultation drafts are not visible to patients."
        )
    try:
        row["structured_data"] = json.loads(row.pop("structured_json") or "{}")
    except Exception:
        row["structured_data"] = {}
    return {"consultation": row}


@router.post("/{consultation_id}/approve")
def approve_consultation(
    consultation_id: str,
    payload: ApproveConsultationRequest,
    user: RequestUser = Depends(get_current_user),
):
    """
    Explicit doctor approval endpoint.
    AI-generated consultation records remain drafts until approved here.
    Saves both Doctor View (clinical_notes/clinical_summary) and Patient View (patient_summary).
    """
    if user.role != "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only doctors can approve and finalize consultations."
        )
    ensure_patient_access(user, payload.patient_id)
    now = utc_now_iso()

    with db_session() as conn:
        existing = row_to_dict(
            conn.execute("SELECT * FROM consultations WHERE id = ?", (consultation_id,)).fetchone()
        )
        if existing:
            clinical_notes = payload.clinical_notes if payload.clinical_notes is not None else existing["clinical_notes"]
            clinical_summary = payload.summary if payload.summary is not None else existing["clinical_summary"]
            patient_summary = payload.patient_summary if payload.patient_summary is not None else existing["patient_summary"]
            structured_json = (
                json.dumps(payload.structured_data)
                if payload.structured_data is not None
                else existing["structured_json"]
            )
            conn.execute(
                """
                UPDATE consultations
                SET patient_id = ?, status = 'approved', clinical_notes = ?, clinical_summary = ?,
                    patient_summary = ?, structured_json = ?, approved_at = ?, approved_by = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    payload.patient_id,
                    clinical_notes,
                    clinical_summary,
                    patient_summary,
                    structured_json,
                    now,
                    user.user_id,
                    now,
                    consultation_id,
                ),
            )
        else:
            # Allow approving a draft generated client-side/demo-mode that wasn't persisted yet
            structured_json = json.dumps(payload.structured_data or {})
            conn.execute(
                """
                INSERT INTO consultations (
                    id, patient_id, doctor_user_id, status, raw_transcript, structured_json,
                    clinical_notes, clinical_summary, patient_summary, approved_at, approved_by, created_at, updated_at
                ) VALUES (?, ?, ?, 'approved', '', ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    consultation_id,
                    payload.patient_id,
                    user.user_id,
                    structured_json,
                    payload.clinical_notes or "",
                    payload.summary or "",
                    payload.patient_summary or "",
                    now,
                    user.user_id,
                    now,
                    now,
                ),
            )

    create_notification(
        user_id=user.user_id,
        patient_id=payload.patient_id,
        title="Consultation Approved",
        message=f"Consultation {consultation_id} approved and saved to longitudinal history for {payload.patient_id}.",
        severity="info",
    )

    return {
        "success": True,
        "consultation_id": consultation_id,
        "patient_id": payload.patient_id,
        "status": "approved",
        "approved_at": now,
        "approved_by": user.user_id,
    }
