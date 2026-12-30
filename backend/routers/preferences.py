from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from services.database import db_session, row_to_dict, utc_now_iso
from utils.auth import RequestUser, get_current_user

router = APIRouter(prefix="/api/preferences", tags=["User Preferences"])


class PreferencesUpdateRequest(BaseModel):
    language: Optional[str] = None
    region: Optional[str] = None
    location: Optional[str] = None
    text_to_speech: Optional[bool] = None


@router.get("")
def get_preferences(user: RequestUser = Depends(get_current_user)):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM user_preferences WHERE user_id = ?", (user.user_id,)).fetchone()
    if not row:
        return {
            "user_id": user.user_id,
            "language": "en",
            "region": "IN",
            "location": "",
            "text_to_speech": False,
        }
    data = row_to_dict(row)
    data["text_to_speech"] = bool(data.get("text_to_speech"))
    return data


@router.put("")
def update_preferences(
    payload: PreferencesUpdateRequest,
    user: RequestUser = Depends(get_current_user),
):
    current = get_preferences(user)
    language = payload.language if payload.language is not None else current["language"]
    region = payload.region if payload.region is not None else current["region"]
    location = payload.location if payload.location is not None else current["location"]
    tts = int(payload.text_to_speech if payload.text_to_speech is not None else current["text_to_speech"])
    now = utc_now_iso()

    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO user_preferences (user_id, language, region, location, text_to_speech, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                language = excluded.language,
                region = excluded.region,
                location = excluded.location,
                text_to_speech = excluded.text_to_speech,
                updated_at = excluded.updated_at
            """,
            (user.user_id, language, region, location, tts, now),
        )

    return {
        "user_id": user.user_id,
        "language": language,
        "region": region,
        "location": location,
        "text_to_speech": bool(tts),
        "updated_at": now,
    }
