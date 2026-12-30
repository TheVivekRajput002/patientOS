from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from services.database import db_session, row_to_dict
from utils.auth import RequestUser, get_current_user

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


class MarkReadRequest(BaseModel):
    notification_id: Optional[str] = None


@router.get("")
def list_notifications(user: RequestUser = Depends(get_current_user)):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT * FROM notifications
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT 50
            """,
            (user.user_id,),
        ).fetchall()
    items = []
    unread = 0
    for r in rows:
        d = row_to_dict(r)
        d["is_read"] = bool(d.get("is_read"))
        if not d["is_read"]:
            unread += 1
        items.append(d)
    return {"notifications": items, "unread_count": unread}


@router.post("/mark-read")
def mark_notifications_read(
    payload: MarkReadRequest,
    user: RequestUser = Depends(get_current_user),
):
    with db_session() as conn:
        if payload.notification_id:
            conn.execute(
                "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
                (payload.notification_id, user.user_id),
            )
        else:
            conn.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (user.user_id,))
    return {"success": True}
