import json
import uuid
from datetime import date
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel, Field

from services.database import create_notification, db_session, row_to_dict, utc_now_iso
from services.metric_normalizer import normalize_and_evaluate
from services.report_extraction_service import (
    build_report_summaries,
    classify_document,
    extract_metrics_from_text,
    extract_structured_report,
)
from utils.auth import RequestUser, ensure_patient_access, get_current_user

router = APIRouter(prefix="/api/reports", tags=["Medical Reports (Patient-Scoped)"])


class ReportTextUploadRequest(BaseModel):
    patient_id: str = Field(..., description="Target patient ID (mandatory)")
    filename: str = Field(default="Lab_Report.txt")
    raw_text: str = Field(..., min_length=1, description="Extracted OCR or report text")
    report_date: Optional[str] = Field(default=None, description="YYYY-MM-DD")


class MetricCorrectionItem(BaseModel):
    metric_id: Optional[str] = None
    original_name: str
    value: float
    unit: Optional[str] = None


class ReportCorrectionRequest(BaseModel):
    metrics: List[MetricCorrectionItem]


def _persist_report(
    patient_id: str,
    user: RequestUser,
    filename: str,
    raw_text: str,
    report_date: str,
    storage_url: Optional[str] = None,
) -> dict:
    uploader_role = "patient-uploaded" if user.role == "patient" else "doctor"
    extracted = extract_structured_report(raw_text, filename, report_date, uploader_role)
    doc_type = extracted["document_type"]
    metrics = extracted["metrics"]
    findings = extracted["findings"]
    summaries = {
        "clinical_summary": extracted["clinical_summary"],
        "patient_summary": extracted["patient_summary"],
    }

    report_id = f"rep_{uuid.uuid4().hex[:10]}"
    now = utc_now_iso()

    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO medical_reports (
                id, patient_id, uploaded_by, uploader_role, filename, document_type,
                storage_url, storage_file_id, report_date, raw_ocr_text, structured_json,
                clinical_summary, patient_summary, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 'completed', ?, ?)
            """,
            (
                report_id,
                patient_id,
                user.user_id,
                uploader_role,
                filename,
                doc_type,
                storage_url,
                report_date,
                raw_text,
                json.dumps({"metrics": metrics, "findings": findings}),
                summaries["clinical_summary"],
                summaries["patient_summary"],
                now,
                now,
            ),
        )

        saved_metrics = []
        has_flag = False
        for m in metrics:
            mid = f"met_{uuid.uuid4().hex[:10]}"
            if m["flag_status"] in ("low", "high"):
                has_flag = True
            conn.execute(
                """
                INSERT INTO medical_metrics (
                    id, patient_id, report_id, original_name, normalized_name, value, unit,
                    reference_low, reference_high, flag_status, measured_at, source_type, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'report', ?, ?)
                """,
                (
                    mid,
                    patient_id,
                    report_id,
                    m["original_name"],
                    m["normalized_name"],
                    m["value"],
                    m["unit"],
                    m["reference_low"],
                    m["reference_high"],
                    m["flag_status"],
                    report_date,
                    now,
                    now,
                ),
            )
            saved_metrics.append({**m, "id": mid})

    if has_flag:
        create_notification(
            user_id=user.user_id,
            patient_id=patient_id,
            title=f"Attention Flag in {filename}",
            message=f"One or more values in {doc_type} ({report_date}) are outside general reference ranges. For clinical review only — not a diagnosis.",
            severity="attention",
        )
    else:
        create_notification(
            user_id=user.user_id,
            patient_id=patient_id,
            title=f"Report Processed: {filename}",
            message=f"{doc_type} ({report_date}) saved with {len(saved_metrics)} normalized metrics.",
            severity="info",
        )

    return {
        "id": report_id,
        "patient_id": patient_id,
        "uploader_role": uploader_role,
        "filename": filename,
        "document_type": doc_type,
        "report_date": report_date,
        "status": "completed",
        "storage_url": storage_url,
        "raw_ocr_text": raw_text,
        "metrics": saved_metrics,
        "findings": findings,
        "clinical_summary": summaries["clinical_summary"],
        "patient_summary": summaries["patient_summary"],
        "created_at": now,
    }


@router.get("/{patient_id}")
def list_patient_reports(
    patient_id: str,
    user: RequestUser = Depends(get_current_user),
):
    ensure_patient_access(user, patient_id)
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT * FROM medical_reports
            WHERE patient_id = ?
            ORDER BY report_date DESC, created_at DESC
            """,
            (patient_id,),
        ).fetchall()

    reports = []
    for r in rows:
        item = row_to_dict(r)
        try:
            item["structured_data"] = json.loads(item.pop("structured_json") or "{}")
        except Exception:
            item["structured_data"] = {}
        reports.append(item)

    return {"patient_id": patient_id, "count": len(reports), "reports": reports}


@router.post("/process-text", status_code=status.HTTP_201_CREATED)
def process_report_text(
    payload: ReportTextUploadRequest,
    user: RequestUser = Depends(get_current_user),
):
    """Patient-scoped structured medical report processing & auto-save from extracted text."""
    ensure_patient_access(user, payload.patient_id)
    rdate = payload.report_date or date.today().isoformat()
    report = _persist_report(
        patient_id=payload.patient_id,
        user=user,
        filename=payload.filename,
        raw_text=payload.raw_text,
        report_date=rdate,
    )
    return {"success": True, "report": report}


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_medical_report(
    file: UploadFile = File(...),
    patient_id: str = Form(..., description="Mandatory target patient ID"),
    report_date: Optional[str] = Form(default=None),
    user: RequestUser = Depends(get_current_user),
):
    """
    Upload a patient-scoped medical report image/PDF.
    Runs PaddleOCR when available (images), classifies document, extracts & normalizes metrics,
    generates dual summaries, and auto-saves to database.
    """
    ensure_patient_access(user, patient_id)
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded report file is empty.")

    raw_text = ""
    filename_lower = (file.filename or "").lower()
    is_pdf = (
        file.content_type == "application/pdf"
        or filename_lower.endswith(".pdf")
        or contents[:4] == b"%PDF"
    )

    if file.content_type and file.content_type.startswith("text/") or filename_lower.endswith(".txt"):
        raw_text = contents.decode("utf-8", errors="ignore")
    elif is_pdf:
        try:
            import io
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(contents))
            pages_text = [page.extract_text() or "" for page in reader.pages]
            raw_text = "\n".join(p for p in pages_text if p.strip()).strip()
            if not raw_text:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="This PDF appears to be a scanned image with no embedded text. Install PaddleOCR for image-based PDFs or paste the report text below.",
                )
        except HTTPException:
            raise
        except Exception as err:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Could not read PDF file: {err}",
            )
    else:
        try:
            from services.ocr_service import ocr_service
            ocr_result = ocr_service.process_image_bytes(contents)
            raw_text = ocr_result.get("full_text", "")
        except Exception as err:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=(
                    f"Image OCR failed ({err}). Ensure the file is a valid PNG/JPG image "
                    "and PaddleOCR is installed (pip install paddleocr paddlepaddle), "
                    "or upload a text-based PDF / paste lab text directly."
                ),
            )

    rdate = report_date or date.today().isoformat()
    report = _persist_report(
        patient_id=patient_id,
        user=user,
        filename=file.filename or "medical_report",
        raw_text=raw_text,
        report_date=rdate,
    )
    return {"success": True, "report": report}


@router.patch("/{report_id}/metrics")
def correct_report_metrics(
    report_id: str,
    payload: ReportCorrectionRequest,
    user: RequestUser = Depends(get_current_user),
):
    """
    Allow authorized doctors to edit/correct extracted OCR metric values after auto-save.
    Re-normalizes metric names, re-evaluates reference flags, and refreshes dual summaries.
    """
    if user.role != "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only doctors can edit or correct extracted report values.",
        )

    with db_session() as conn:
        report = row_to_dict(
            conn.execute("SELECT * FROM medical_reports WHERE id = ?", (report_id,)).fetchone()
        )
        if not report:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medical report not found.")

    ensure_patient_access(user, report["patient_id"])
    now = utc_now_iso()

    normalized_metrics = []
    with db_session() as conn:
        conn.execute("DELETE FROM medical_metrics WHERE report_id = ?", (report_id,))
        for item in payload.metrics:
            ev = normalize_and_evaluate(item.original_name, item.value, unit=item.unit)
            mid = item.metric_id or f"met_{uuid.uuid4().hex[:10]}"
            conn.execute(
                """
                INSERT INTO medical_metrics (
                    id, patient_id, report_id, original_name, normalized_name, value, unit,
                    reference_low, reference_high, flag_status, measured_at, source_type,
                    corrected_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'report', ?, ?, ?)
                """,
                (
                    mid,
                    report["patient_id"],
                    report_id,
                    ev["original_name"],
                    ev["normalized_name"],
                    ev["value"],
                    ev["unit"],
                    ev["reference_low"],
                    ev["reference_high"],
                    ev["flag_status"],
                    report["report_date"],
                    user.user_id,
                    now,
                    now,
                ),
            )
            normalized_metrics.append({**ev, "id": mid, "corrected_by": user.user_id})

        summaries = build_report_summaries(
            report["document_type"],
            normalized_metrics,
            report["report_date"],
            report["uploader_role"],
        )
        conn.execute(
            """
            UPDATE medical_reports
            SET structured_json = ?, clinical_summary = ?, patient_summary = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                json.dumps({"metrics": normalized_metrics}),
                summaries["clinical_summary"],
                summaries["patient_summary"],
                now,
                report_id,
            ),
        )

    return {
        "success": True,
        "report_id": report_id,
        "metrics": normalized_metrics,
        "clinical_summary": summaries["clinical_summary"],
        "patient_summary": summaries["patient_summary"],
    }
