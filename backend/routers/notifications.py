"""
In-app notifications for follows, comments and new posts from followed developers.

Endpoints
---------
GET  /users/{user_id}/notifications               Your notifications, newest first.
GET  /users/{user_id}/notifications/unread-count  Number for the header bell.
POST /users/{user_id}/notifications/read-all      Mark all of them as read.
POST /notifications/{notification_id}/read        Mark one as read.

Every endpoint needs the signed-in user (`Authorization: Bearer <token>`, 401
otherwise), taken from the JWT only. Asking for another user's
notifications, or marking one that isn't yours, is a 403.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from db.deps import get_current_user, get_db
from models.comment import Comment
from models.developer_profile import DeveloperProfile
from models.notification import NOTIFICATION_TYPE_FOLLOW, NOTIFICATION_TYPE_POST, Notification
from models.user import User
from models.user_profile import UserProfile
from schemas.notification import (
    NotificationActor,
    NotificationListResponse,
    NotificationResponse,
    UnreadCountResponse,
)

router = APIRouter(tags=["notifications"])

COMMENT_PREVIEW_LENGTH = 80


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _require_self(user_id: UUID, user: User) -> None:
    if user_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only see your own notifications.",
        )


def _unread_count(db: Session, user_id: UUID) -> int:
    return (
        db.query(Notification)
        .filter(Notification.recipient_id == user_id, Notification.is_read.is_(False))
        .count()
    )


def _preview(body: str) -> str:
    if len(body) <= COMMENT_PREVIEW_LENGTH:
        return body
    return body[: COMMENT_PREVIEW_LENGTH - 1].rstrip() + "…"


def _to_responses(db: Session, notifications: list[Notification]) -> list[NotificationResponse]:
    """Attach actor and comment info, one query each (no N+1)."""
    if not notifications:
        return []

    actor_ids = {n.actor_id for n in notifications}
    rows = (
        db.query(User, UserProfile, DeveloperProfile)
        .outerjoin(UserProfile, UserProfile.user_id == User.user_id)
        .outerjoin(DeveloperProfile, DeveloperProfile.user_id == User.user_id)
        .filter(User.user_id.in_(actor_ids))
        .all()
    )
    actors = {}
    for user, profile, dev in rows:
        # Same precedence as the public profile: custom profile, then studio.
        display_name = (
            (profile.display_name if profile else None)
            or (dev.studio_name if dev else None)
            or user.username
        )
        avatar_url = (profile.avatar_url if profile else None) or (
            dev.avatar_url if dev else None
        )
        actors[user.user_id] = NotificationActor(
            user_id=user.user_id,
            username=user.username,
            display_name=display_name,
            avatar_url=avatar_url,
        )

    comment_ids = {n.comment_id for n in notifications if n.comment_id}
    comments = (
        {c.comment_id: c for c in db.query(Comment).filter(Comment.comment_id.in_(comment_ids))}
        if comment_ids
        else {}
    )

    responses = []
    for n in notifications:
        comment = comments.get(n.comment_id)
        if n.type == NOTIFICATION_TYPE_FOLLOW:
            target_kind = "profile"
        elif n.type == NOTIFICATION_TYPE_POST:
            target_kind = "post"
        elif comment is not None and comment.clip_id is not None:
            target_kind = "clip"
        else:
            target_kind = "post"
        responses.append(
            NotificationResponse(
                notification_id=n.notification_id,
                type=n.type,
                target_kind=target_kind,
                link=n.link,
                is_read=n.is_read,
                created_at=n.created_at,
                actor=actors[n.actor_id],
                comment_preview=_preview(comment.body) if comment else None,
            )
        )
    return responses


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get(
    "/users/{user_id}/notifications",
    response_model=NotificationListResponse,
    summary="List your notifications, newest first",
)
def list_notifications(
    user_id: UUID,
    unread_only: bool = Query(False, description="Only unread notifications."),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_self(user_id, user)
    query = db.query(Notification).filter(Notification.recipient_id == user_id)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    total = query.count()
    # notification_id breaks created_at ties so pages never repeat or skip.
    notifications = (
        query.order_by(Notification.created_at.desc(), Notification.notification_id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return NotificationListResponse(
        items=_to_responses(db, notifications),
        total=total,
        unread_count=_unread_count(db, user_id),
    )


@router.get(
    "/users/{user_id}/notifications/unread-count",
    response_model=UnreadCountResponse,
    summary="Count your unread notifications",
)
def unread_count(
    user_id: UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_self(user_id, user)
    return UnreadCountResponse(unread_count=_unread_count(db, user_id))


@router.post(
    "/users/{user_id}/notifications/read-all",
    response_model=UnreadCountResponse,
    summary="Mark all your notifications as read",
)
def mark_all_read(
    user_id: UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_self(user_id, user)
    db.query(Notification).filter(
        Notification.recipient_id == user_id, Notification.is_read.is_(False)
    ).update({Notification.is_read: True}, synchronize_session=False)
    db.commit()
    return UnreadCountResponse(unread_count=0)


@router.post(
    "/notifications/{notification_id}/read",
    response_model=NotificationResponse,
    summary="Mark one notification as read",
)
def mark_read(
    notification_id: UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notification = db.get(Notification, notification_id)
    if notification is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    if notification.recipient_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only change your own notifications.",
        )
    if not notification.is_read:
        notification.is_read = True
        db.commit()
        db.refresh(notification)
    return _to_responses(db, [notification])[0]
