from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel

# Keep in sync with frontend/lib/notificationsApi.ts
NotificationType = Literal["follow", "comment", "post"]
NotificationTargetKind = Literal["profile", "clip", "post"]


class NotificationActor(BaseModel):
    user_id: UUID
    username: str
    display_name: str
    avatar_url: Optional[str]


class NotificationResponse(BaseModel):
    notification_id: UUID
    type: NotificationType
    target_kind: NotificationTargetKind
    link: str
    is_read: bool
    created_at: datetime
    actor: NotificationActor
    # First part of the comment, for "commented on your clip: …".
    comment_preview: Optional[str] = None


class NotificationListResponse(BaseModel):
    items: list[NotificationResponse]
    total: int
    unread_count: int


class UnreadCountResponse(BaseModel):
    unread_count: int
