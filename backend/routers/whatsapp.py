import json
import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from services.whatsapp_service import (
    build_patient_share_payload,
    download_whatsapp_media,
    extract_text_from_media_bytes,
    get_whatsapp_config,
    handle_inbound_report_upload,
    handle_inbound_text,
    mark_message_processed,
    send_whatsapp_text_message,
    verify_meta_signature,
)
from utils.auth import RequestUser, ensure_patient_access, get_current_user

logger = logging.getLogger("patientOS.router.whatsapp")
router = APIRouter(prefix="/api/whatsapp", tags=["WhatsApp Cloud API & Share"])


class WhatsAppSimulateRequest(BaseModel):
    sender_phone: str = Field(
        default="+91-9876543210",
        description="Simulated sender WhatsApp phone number (e.g., +91-9876543210)",
    )
    message_type: str = Field(
        default="text",
        pattern="^(text|report_text)$",
        description="'text' for Q&A / LINK command, or 'report_text' for simulated lab report OCR upload",
    )
    text: str = Field(..., min_length=1, description="Message body or extracted lab report text")
    filename: Optional[str] = Field(default="WhatsApp_Lab_Report.jpg")
    report_date: Optional[str] = Field(default=None)
    send_via_cloud_api: bool = Field(
        default=False,
        description="If True and Meta Cloud API credentials are set, also dispatch the reply via Graph API",
    )


@router.get("/status")
def whatsapp_status():
    """
    Return non-sensitive Meta WhatsApp Cloud API configuration status and free-tier capabilities.
    Never exposes secret tokens.
    """
    cfg = get_whatsapp_config()
    return {
        "service": "PatientOS WhatsApp Integration",
        "cloud_api_ready": cfg["cloud_api_ready"],
        "verify_token_set": cfg["verify_token_set"],
        "access_token_set": cfg["access_token_set"],
        "phone_number_id_set": cfg["phone_number_id_set"],
        "app_secret_set": cfg["app_secret_set"],
        "api_version": cfg["api_version"],
        "bot_number": f"+{cfg['bot_number']}" if cfg["bot_number"] else None,
        "webhook_path": "/api/whatsapp/webhook",
        "features": {
            "wa_me_click_to_chat": True,
            "inbound_patient_qa": True,
            "inbound_report_ocr": True,
            "invite_code_self_linking": True,
        },
        "free_tier_notes": {
            "wa_me_sharing": "100% free forever (no API call required)",
            "meta_sandbox": "Free virtual test number for up to 5 verified recipient phones",
            "service_window_replies": "1,000 free customer-initiated service replies/month within 24h window",
        },
    }


@router.get("/webhook")
def verify_whatsapp_webhook(
    hub_mode: Optional[str] = Query(default=None, alias="hub.mode"),
    hub_verify_token: Optional[str] = Query(default=None, alias="hub.verify_token"),
    hub_challenge: Optional[str] = Query(default=None, alias="hub.challenge"),
):
    """
    Official Meta WhatsApp Cloud API Webhook Verification endpoint.
    Echoes hub.challenge as plain text when hub.verify_token matches WHATSAPP_VERIFY_TOKEN.
    """
    cfg = get_whatsapp_config()
    if hub_mode == "subscribe" and hub_verify_token == cfg["verify_token"]:
        logger.info("Meta WhatsApp webhook verified successfully.")
        return PlainTextResponse(content=hub_challenge or "", status_code=status.HTTP_200_OK)

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="WhatsApp webhook verification failed: invalid hub.verify_token.",
    )


@router.post("/webhook")
async def receive_whatsapp_webhook(request: Request):
    """
    Official Meta WhatsApp Cloud API Inbound Webhook receiver.
    Processes patient-initiated text queries, LINK <INVITE_CODE> commands, and lab report images/PDFs,
    and replies within Meta's free 24-hour customer service window.
    """
    raw_body = await request.body()
    signature = request.headers.get("X-Hub-Signature-256")
    if not verify_meta_signature(raw_body, signature):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid X-Hub-Signature-256 header.",
        )

    try:
        payload: Dict[str, Any] = json.loads(raw_body.decode("utf-8") or "{}")
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid JSON webhook payload.")

    processed_events: List[Dict[str, Any]] = []

    for entry in payload.get("entry") or []:
        for change in entry.get("changes") or []:
            value = change.get("value") or {}
            messages = value.get("messages") or []

            for msg in messages:
                msg_id = msg.get("id")
                if not mark_message_processed(msg_id):
                    continue

                sender = msg.get("from") or ""
                msg_type = (msg.get("type") or "").lower()
                reply_text = ""
                outcome: Dict[str, Any] = {"message_id": msg_id, "type": msg_type, "from": sender}

                try:
                    if msg_type == "text":
                        body = ((msg.get("text") or {}).get("body") or "").strip()
                        result = handle_inbound_text(sender, body)
                        reply_text = result["reply"]
                        outcome["patient_id"] = result.get("patient_id")
                        outcome["intent"] = result.get("intent")

                    elif msg_type in ("image", "document"):
                        media_obj = msg.get(msg_type) or {}
                        media_id = media_obj.get("id")
                        caption = media_obj.get("caption") or ""
                        orig_filename = media_obj.get("filename")

                        if not media_id:
                            reply_text = "⚠️ Could not read the attached file from WhatsApp. Please resend a clear image or PDF."
                        else:
                            media_bytes, dl_filename, mime_type = download_whatsapp_media(media_id)
                            final_filename = orig_filename or dl_filename
                            extracted_text = extract_text_from_media_bytes(
                                contents=media_bytes,
                                filename=final_filename,
                                mime_type=mime_type,
                                caption_fallback=caption,
                            )
                            rep_res = handle_inbound_report_upload(
                                sender_phone=sender,
                                raw_text=extracted_text,
                                filename=final_filename,
                            )
                            reply_text = rep_res["reply"]
                            outcome["patient_id"] = rep_res.get("patient_id")
                            outcome["intent"] = "report_upload"

                    else:
                        reply_text = (
                            "PatientOS WhatsApp Assistant currently supports *text questions* and "
                            "*lab report photos/PDFs*. Reply `HELP` for examples."
                        )
                        outcome["intent"] = "unsupported_media"

                except Exception as exc:
                    logger.error("Error handling inbound WhatsApp message %s: %s", msg_id, exc, exc_info=True)
                    reply_text = (
                        "⚠️ Sorry, PatientOS could not process that file/message right now. "
                        "Please ensure lab report images are clear or try asking a text question."
                    )
                    outcome["error"] = str(exc)

                if reply_text and sender:
                    delivery = send_whatsapp_text_message(sender, reply_text)
                    outcome["delivery"] = delivery

                processed_events.append(outcome)

    return {"status": "ok", "processed_count": len(processed_events), "events": processed_events}


@router.post("/simulate")
def simulate_inbound_whatsapp(
    payload: WhatsAppSimulateRequest,
    user: RequestUser = Depends(get_current_user),
):
    """
    Local & demo simulator for the exact Meta WhatsApp Cloud API inbound pipeline.
    Lets clinicians/evaluators test patient-scoped WhatsApp Q&A, LINK <INVITE_CODE>, and lab report uploads
    without needing a live ngrok tunnel, and optionally dispatches via Meta Cloud API when configured.
    """
    if payload.message_type == "report_text":
        result = handle_inbound_report_upload(
            sender_phone=payload.sender_phone,
            raw_text=payload.text,
            filename=payload.filename or "WhatsApp_Lab_Report.jpg",
            report_date=payload.report_date,
        )
    else:
        result = handle_inbound_text(
            sender_phone=payload.sender_phone,
            text=payload.text,
        )

    delivery = None
    if payload.send_via_cloud_api:
        delivery = send_whatsapp_text_message(payload.sender_phone, result["reply"])

    return {
        "simulated": True,
        "requested_by": user.user_id,
        "sender_phone": payload.sender_phone,
        "message_type": payload.message_type,
        "result": result,
        "cloud_delivery": delivery,
    }


@router.get("/{patient_id}/share-link")
def get_patient_whatsapp_share_link(
    patient_id: str,
    kind: str = Query(
        default="invite",
        pattern="^(invite|latest_consultation|latest_report)$",
        description="Type of patient-scoped WhatsApp share link to build",
    ),
    user: RequestUser = Depends(get_current_user),
):
    """
    Generate a patient-scoped, zero-cost wa.me Click-to-Chat share link
    (for onboarding invite code, latest approved consultation summary, or latest report summary).
    """
    patient = ensure_patient_access(user, patient_id)
    return build_patient_share_payload(patient, kind=kind)
