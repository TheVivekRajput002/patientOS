import hashlib
import hmac
import io
import json
import logging
import os
import re
import urllib.error
import urllib.request
from collections import deque
from datetime import date
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote

from services.assistant_service import ask_patient_assistant
from services.database import create_notification, db_session, row_to_dict, utc_now_iso
from utils.auth import RequestUser
from utils.env_loader import load_env

logger = logging.getLogger("patientOS.whatsapp")
logger.setLevel(logging.INFO)

# Bounded in-memory deduplication buffer for Meta webhook retries (wamid.*)
_PROCESSED_MESSAGE_IDS: deque = deque(maxlen=500)


def get_whatsapp_config() -> Dict[str, Any]:
    """Load Meta WhatsApp Cloud API configuration from environment variables."""
    load_env()
    verify_token = (os.getenv("WHATSAPP_VERIFY_TOKEN") or "").strip()
    access_token = (os.getenv("WHATSAPP_ACCESS_TOKEN") or "").strip()
    phone_number_id = (os.getenv("WHATSAPP_PHONE_NUMBER_ID") or "").strip()
    app_secret = (os.getenv("WHATSAPP_APP_SECRET") or "").strip()
    api_version = (os.getenv("WHATSAPP_API_VERSION") or "v21.0").strip()
    bot_number = normalize_phone_digits(os.getenv("WHATSAPP_BOT_NUMBER") or "")

    return {
        "verify_token": verify_token or "patientos_whatsapp_verify",
        "verify_token_set": bool(verify_token),
        "access_token": access_token,
        "access_token_set": bool(access_token),
        "phone_number_id": phone_number_id,
        "phone_number_id_set": bool(phone_number_id),
        "app_secret": app_secret,
        "app_secret_set": bool(app_secret),
        "api_version": api_version,
        "bot_number": bot_number,
        "cloud_api_ready": bool(access_token and phone_number_id),
    }


def normalize_phone_digits(phone: Optional[str]) -> str:
    """Strip all non-digit characters from a phone number."""
    if not phone:
        return ""
    return re.sub(r"\D", "", str(phone))


def format_wa_me_phone(phone: Optional[str], default_country_code: str = "91") -> str:
    """
    Format a stored patient phone number into digits suitable for https://wa.me/<digits>.
    Prepends default_country_code (91 for India) when a 10-digit local mobile number is stored.
    """
    digits = normalize_phone_digits(phone)
    if not digits:
        return ""
    if len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) == 10:
        return f"{default_country_code}{digits}"
    return digits


def build_wa_me_url(phone: Optional[str], message: str, default_country_code: str = "91") -> str:
    """Build a zero-cost Click-to-Chat https://wa.me URL with prefilled message text."""
    formatted_phone = format_wa_me_phone(phone, default_country_code=default_country_code)
    encoded_text = quote((message or "").strip())
    if formatted_phone:
        return f"https://wa.me/{formatted_phone}?text={encoded_text}"
    return f"https://wa.me/?text={encoded_text}"


def verify_meta_signature(raw_body: bytes, signature_header: Optional[str]) -> bool:
    """
    Validate Meta's X-Hub-Signature-256 header when WHATSAPP_APP_SECRET is configured.
    If WHATSAPP_APP_SECRET is not set (local/sandbox testing), returns True.
    """
    cfg = get_whatsapp_config()
    secret = cfg["app_secret"]
    if not secret:
        return True
    if not signature_header or not signature_header.startswith("sha256="):
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    provided = signature_header.split("=", 1)[1].strip()
    return hmac.compare_digest(expected, provided)


def resolve_patient_by_phone(sender_phone: str) -> Optional[Dict[str, Any]]:
    """
    Resolve an incoming WhatsApp sender number strictly to a single patient record.
    Matches full E.164 digits first, then falls back to an unambiguous last-10-digits match.
    Never returns a record if multiple patients share the same phone suffix.
    """
    sender_digits = format_wa_me_phone(sender_phone)
    if len(sender_digits) < 10:
        return None
    sender_tail = sender_digits[-10:]

    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM patients WHERE phone IS NOT NULL AND TRIM(phone) != ''"
        ).fetchall()

    exact_matches: List[Dict[str, Any]] = []
    tail_matches: List[Dict[str, Any]] = []

    for r in rows:
        p = row_to_dict(r)
        p_digits = format_wa_me_phone(p.get("phone"))
        if not p_digits:
            continue
        if p_digits == sender_digits:
            exact_matches.append(p)
        elif len(p_digits) >= 10 and p_digits[-10:] == sender_tail:
            tail_matches.append(p)

    if len(exact_matches) == 1:
        return exact_matches[0]
    if len(exact_matches) > 1:
        logger.warning("Ambiguous exact WhatsApp phone match for tail %s", sender_tail)
        return None
    if len(tail_matches) == 1:
        return tail_matches[0]
    return None


def link_whatsapp_phone_by_invite_code(sender_phone: str, invite_code: str) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    """Allow a patient to bind their WhatsApp phone number to their PatientOS profile using LINK <INVITE_CODE>."""
    cleaned_code = (invite_code or "").strip().upper()
    sender_digits = format_wa_me_phone(sender_phone)
    if not cleaned_code or len(sender_digits) < 10:
        return (
            False,
            "Invalid format. Please send: LINK <YOUR-INVITE-CODE> (for example: LINK ANITA-8492).",
            None,
        )

    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM patients WHERE UPPER(invite_code) = ?",
            (cleaned_code,),
        ).fetchone()
        if not row:
            return (
                False,
                f"Invite code '{cleaned_code}' was not found. Please check the code shared by your doctor.",
                None,
            )

        patient = row_to_dict(row)
        now = utc_now_iso()
        stored_phone = f"+{sender_digits}"
        conn.execute(
            "UPDATE patients SET phone = ?, updated_at = ? WHERE id = ?",
            (stored_phone, now, patient["id"]),
        )
        updated = row_to_dict(
            conn.execute("SELECT * FROM patients WHERE id = ?", (patient["id"],)).fetchone()
        )

    if updated and updated.get("created_by"):
        create_notification(
            user_id=updated["created_by"],
            patient_id=updated["id"],
            title=f"WhatsApp Linked: {updated['full_name']}",
            message=f"{updated['full_name']} ({updated['id']}) linked WhatsApp number {stored_phone} via invite code.",
            severity="info",
            channel="in_app",
        )

    reply = (
        f"✅ *PatientOS Connected*\n"
        f"Your WhatsApp is now linked to *{updated['full_name']}* (`{updated['id']}`).\n\n"
        f"You can now:\n"
        f"• Ask about your records (e.g., _\"What was my last Hemoglobin?\"_ or _\"What medicines am I taking?\"_)\n"
        f"• Send a *photo or PDF* of a lab report to extract and save it to your medical timeline."
    )
    return True, reply, updated


def handle_inbound_text(sender_phone: str, text: str) -> Dict[str, Any]:
    """
    Process an incoming WhatsApp text message in a strictly patient-scoped context.
    Supports LINK <INVITE_CODE>, HELP/MENU greeting, and grounded AI Assistant Q&A.
    """
    cleaned = (text or "").strip()
    sender_digits = format_wa_me_phone(sender_phone)

    # 1. Invite-code self-linking command: "LINK <CODE>"
    link_match = re.match(r"^link\s+([A-Za-z0-9_-]{4,32})$", cleaned, flags=re.IGNORECASE)
    if link_match:
        ok, reply, patient = link_whatsapp_phone_by_invite_code(sender_digits, link_match.group(1))
        return {
            "linked": ok,
            "patient_id": patient["id"] if patient else None,
            "patient_name": patient["full_name"] if patient else None,
            "intent": "link_account",
            "reply": reply,
        }

    # 2. Resolve patient strictly from verified phone mapping
    patient = resolve_patient_by_phone(sender_digits)
    if not patient:
        return {
            "linked": False,
            "patient_id": None,
            "patient_name": None,
            "intent": "unlinked_phone",
            "reply": (
                "👋 Welcome to *PatientOS*.\n"
                "This WhatsApp number is not linked to a patient profile yet.\n\n"
                "To connect your medical records, reply with:\n"
                "`LINK <YOUR-INVITE-CODE>`\n"
                "_(Ask your doctor for your PatientOS Invite Code, or ask your clinic to add your phone number to your profile.)_"
            ),
        }

    patient_id = patient["id"]
    patient_name = patient["full_name"]

    # 3. Greeting / Help menu
    if cleaned.lower() in {"hi", "hello", "hey", "help", "menu", "start"}:
        return {
            "linked": True,
            "patient_id": patient_id,
            "patient_name": patient_name,
            "intent": "greeting_menu",
            "reply": (
                f"👋 Hello *{patient_name}* (`{patient_id}`)!\n"
                f"You are connected to your *PatientOS Health Assistant*.\n\n"
                f"*Try asking:*\n"
                f"• _What was my last Hemoglobin level?_\n"
                f"• _Has my blood sugar improved?_\n"
                f"• _What medicines am I currently taking?_\n"
                f"• _Show my health trends_\n\n"
                f"📄 *Upload a Report:* Send a clear photo or PDF of any lab report here to extract and add it to your timeline."
            ),
        }

    # 4. Patient-scoped grounded AI Q&A (reuses deterministic analytics + verified DB context)
    user_id = patient.get("linked_user_id") or f"whatsapp:{sender_digits}"
    qa_result = ask_patient_assistant(
        user_id=user_id,
        user_role="patient",
        patient_id=patient_id,
        question=cleaned,
    )

    answer = qa_result["answer"]
    refs = qa_result.get("references") or []
    ref_lines = []
    for ref in refs[:3]:
        label = ref.get("label") or ref.get("type") or "Record"
        dt = ref.get("date") or ""
        ref_lines.append(f"• {label}" + (f" ({dt})" if dt else ""))

    reply_parts = [
        f"🩺 *PatientOS Assistant* — _{patient_name}_",
        answer,
    ]
    if ref_lines:
        reply_parts.append("*Sources:*\n" + "\n".join(ref_lines))

    return {
        "linked": True,
        "patient_id": patient_id,
        "patient_name": patient_name,
        "intent": qa_result["intent"],
        "references": refs,
        "reply": "\n\n".join(reply_parts),
    }


def extract_text_from_media_bytes(
    contents: bytes,
    filename: str,
    mime_type: Optional[str] = None,
    caption_fallback: Optional[str] = None,
) -> str:
    """Extract text from an inbound WhatsApp PDF, text file, or lab report image."""
    fname_lower = (filename or "").lower()
    mtype = (mime_type or "").lower()
    is_pdf = mtype == "application/pdf" or fname_lower.endswith(".pdf") or contents[:4] == b"%PDF"

    if mtype.startswith("text/") or fname_lower.endswith(".txt"):
        return contents.decode("utf-8", errors="ignore").strip()

    if is_pdf:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(contents))
        pages_text = [page.extract_text() or "" for page in reader.pages]
        extracted = "\n".join(p for p in pages_text if p.strip()).strip()
        if extracted:
            return extracted

    # Image OCR via PaddleOCR
    try:
        from services.ocr_service import ocr_service

        ocr_result = ocr_service.process_image_bytes(contents)
        extracted = (ocr_result.get("full_text") or "").strip()
        if extracted:
            return extracted
    except Exception as exc:
        logger.warning("PaddleOCR unavailable or failed for WhatsApp media (%s): %s", filename, exc)
        if caption_fallback and caption_fallback.strip():
            return caption_fallback.strip()
        raise RuntimeError(f"Could not run OCR on image '{filename}': {exc}") from exc

    if caption_fallback and caption_fallback.strip():
        return caption_fallback.strip()
    raise ValueError("No readable medical text could be extracted from the uploaded document.")


def handle_inbound_report_upload(
    sender_phone: str,
    raw_text: str,
    filename: str = "WhatsApp_Lab_Report.jpg",
    report_date: Optional[str] = None,
    storage_url: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Persist a patient-uploaded medical report sent via WhatsApp under the resolved patient_id.
    Uses the exact report extraction, normalization, and notification pipeline as web uploads.
    """
    from routers.reports import _persist_report

    sender_digits = format_wa_me_phone(sender_phone)
    patient = resolve_patient_by_phone(sender_digits)
    if not patient:
        return {
            "linked": False,
            "patient_id": None,
            "reply": (
                "⚠️ Cannot save report because this WhatsApp number is not linked to a PatientOS record yet.\n"
                "Reply with `LINK <YOUR-INVITE-CODE>` first, then resend your report."
            ),
        }

    user_id = patient.get("linked_user_id") or f"whatsapp:{sender_digits}"
    req_user = RequestUser(user_id=user_id, role="patient")
    rdate = report_date or date.today().isoformat()

    saved_report = _persist_report(
        patient_id=patient["id"],
        user=req_user,
        filename=filename,
        raw_text=raw_text,
        report_date=rdate,
        storage_url=storage_url,
    )

    # Notify primary doctor that the patient uploaded a report over WhatsApp
    if patient.get("created_by"):
        create_notification(
            user_id=patient["created_by"],
            patient_id=patient["id"],
            title=f"WhatsApp Report Uploaded: {patient['full_name']}",
            message=(
                f"{patient['full_name']} uploaded {saved_report['document_type']} ({rdate}) via WhatsApp "
                f"with {len(saved_report['metrics'])} normalized metrics."
            ),
            severity="attention"
            if any(m["flag_status"] in ("low", "high") for m in saved_report["metrics"])
            else "info",
            channel="in_app",
        )

    metric_lines = [
        f"• {m['normalized_name']}: {m['value']} {m['unit'] or ''} ({m['flag_status']})".strip()
        for m in saved_report["metrics"][:6]
    ]
    metrics_block = "\n".join(metric_lines) if metric_lines else "• Text saved to your medical timeline."

    reply = (
        f"📄 *Report Saved to PatientOS* — _{patient['full_name']}_\n"
        f"*Type:* {saved_report['document_type']} ({rdate})\n\n"
        f"{saved_report['patient_summary']}\n\n"
        f"*Extracted Measurements:*\n{metrics_block}\n\n"
        f"_Tagged as patient-uploaded. Flags are for doctor review only, not diagnoses._"
    )
    return {
        "linked": True,
        "patient_id": patient["id"],
        "patient_name": patient["full_name"],
        "report": saved_report,
        "reply": reply,
    }


def download_whatsapp_media(media_id: str) -> Tuple[bytes, str, str]:
    """Download inbound media bytes from Meta Graph API using WHATSAPP_ACCESS_TOKEN."""
    cfg = get_whatsapp_config()
    if not cfg["access_token"]:
        raise RuntimeError("WHATSAPP_ACCESS_TOKEN is not configured.")

    meta_url = f"https://graph.facebook.com/{cfg['api_version']}/{media_id}"
    req = urllib.request.Request(
        meta_url,
        headers={"Authorization": f"Bearer {cfg['access_token']}"},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        info = json.loads(resp.read().decode("utf-8"))

    download_url = info.get("url")
    mime_type = info.get("mime_type") or "application/octet-stream"
    if not download_url:
        raise RuntimeError("Meta Graph API did not return a download URL for media.")

    media_req = urllib.request.Request(
        download_url,
        headers={"Authorization": f"Bearer {cfg['access_token']}"},
        method="GET",
    )
    with urllib.request.urlopen(media_req, timeout=30) as media_resp:
        content = media_resp.read()

    ext = ".pdf" if "pdf" in mime_type else ".jpg"
    filename = f"whatsapp_{media_id[:10]}{ext}"
    return content, filename, mime_type


def send_whatsapp_text_message(recipient_phone: str, body: str) -> Dict[str, Any]:
    """
    Send a free-form service reply within Meta's 24-hour customer service window.
    Uses Meta WhatsApp Cloud API directly (1,000 free service messages/month; free in Sandbox).
    """
    cfg = get_whatsapp_config()
    recipient_digits = format_wa_me_phone(recipient_phone)
    if not recipient_digits:
        return {"sent": False, "reason": "invalid_recipient_phone"}

    if not cfg["cloud_api_ready"]:
        return {
            "sent": False,
            "reason": "cloud_api_not_configured",
            "recipient": recipient_digits,
            "preview": body,
        }

    endpoint = f"https://graph.facebook.com/{cfg['api_version']}/{cfg['phone_number_id']}/messages"
    payload = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": recipient_digits,
        "type": "text",
        "text": {
            "preview_url": False,
            "body": (body or "")[:4000],
        },
    }
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=data,
        headers={
            "Authorization": f"Bearer {cfg['access_token']}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            resp_data = json.loads(resp.read().decode("utf-8"))
        return {"sent": True, "recipient": recipient_digits, "meta_response": resp_data}
    except urllib.error.HTTPError as err:
        err_body = err.read().decode("utf-8", errors="ignore")
        logger.error("Meta Cloud API send error (%s): %s", err.code, err_body)
        return {"sent": False, "reason": f"http_{err.code}", "detail": err_body}
    except Exception as exc:
        logger.error("Meta Cloud API send exception: %s", exc)
        return {"sent": False, "reason": "network_error", "detail": str(exc)}


def mark_message_processed(message_id: Optional[str]) -> bool:
    """Return False if message_id was already processed (webhook retry), True otherwise."""
    if not message_id:
        return True
    if message_id in _PROCESSED_MESSAGE_IDS:
        return False
    _PROCESSED_MESSAGE_IDS.append(message_id)
    return True


def build_patient_share_payload(patient: Dict[str, Any], kind: str = "invite") -> Dict[str, Any]:
    """
    Build zero-cost wa.me Click-to-Chat share messages for a specific patient:
    - 'invite': Onboarding invite code + WhatsApp LINK command
    - 'latest_consultation': Latest approved consultation's simplified patient_summary
    - 'latest_report': Latest medical report's simplified patient_summary
    """
    cfg = get_whatsapp_config()
    patient_id = patient["id"]
    patient_name = patient["full_name"]
    phone = patient.get("phone")
    invite_code = patient.get("invite_code") or ""

    if kind == "latest_consultation":
        with db_session() as conn:
            con = row_to_dict(
                conn.execute(
                    """
                    SELECT * FROM consultations
                    WHERE patient_id = ? AND status = 'approved'
                    ORDER BY approved_at DESC, created_at DESC
                    LIMIT 1
                    """,
                    (patient_id,),
                ).fetchone()
            )
        if not con:
            msg = (
                f"Hello {patient_name}, your PatientOS profile ({patient_id}) is ready. "
                f"Use invite code {invite_code} to view your records once your consultation is approved."
            )
        else:
            dt = (con.get("approved_at") or con.get("created_at") or "")[:10]
            summary = con.get("patient_summary") or con.get("clinical_summary") or "Consultation approved."
            msg = (
                f"🩺 *PatientOS Visit Summary* ({dt})\n"
                f"Patient: *{patient_name}* ({patient_id})\n\n"
                f"{summary}\n\n"
                f"_Shared by your doctor via PatientOS._"
            )
        return {
            "patient_id": patient_id,
            "kind": kind,
            "phone": phone,
            "message": msg,
            "wa_me_url": build_wa_me_url(phone, msg),
        }

    if kind == "latest_report":
        with db_session() as conn:
            rep = row_to_dict(
                conn.execute(
                    """
                    SELECT * FROM medical_reports
                    WHERE patient_id = ?
                    ORDER BY report_date DESC, created_at DESC
                    LIMIT 1
                    """,
                    (patient_id,),
                ).fetchone()
            )
        if not rep:
            msg = f"Hello {patient_name}, no lab reports are recorded yet in your PatientOS profile ({patient_id})."
        else:
            msg = (
                f"📄 *PatientOS Report Summary* ({rep['report_date']})\n"
                f"Patient: *{patient_name}* ({patient_id})\n"
                f"Report: {rep['document_type']}\n\n"
                f"{rep['patient_summary']}\n\n"
                f"_Note: Attention flags are for clinical review, not diagnoses._"
            )
        return {
            "patient_id": patient_id,
            "kind": kind,
            "phone": phone,
            "message": msg,
            "wa_me_url": build_wa_me_url(phone, msg),
        }

    # Default: 'invite'
    bot_hint = (
        f"\n• Or message `LINK {invite_code}` to our PatientOS WhatsApp Assistant (+{cfg['bot_number']})."
        if cfg["bot_number"] and invite_code
        else f"\n• On WhatsApp Assistant, send: `LINK {invite_code}`"
        if invite_code
        else ""
    )
    msg = (
        f"👋 Hello *{patient_name}*,\n"
        f"Your doctor created your longitudinal health record on *PatientOS* (`{patient_id}`).\n\n"
        f"🔑 *Your Invite Code:* `{invite_code}`"
        f"{bot_hint}"
    )
    return {
        "patient_id": patient_id,
        "kind": "invite",
        "phone": phone,
        "invite_code": invite_code,
        "message": msg,
        "wa_me_url": build_wa_me_url(phone, msg),
        "bot_link_url": build_wa_me_url(cfg["bot_number"], f"LINK {invite_code}") if cfg["bot_number"] and invite_code else None,
    }
