from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


# ---------------------------------------------------------------------------
# Response bodies
# ---------------------------------------------------------------------------

class VideoClipResponse(BaseModel):
    """
    Returned to the client after a successful upload or list query.
    Never exposes the raw S3 key to the frontend.
    """

    clip_id: UUID
    game_id: UUID
    developer_id: UUID
    title: str
    playback_url: str
    file_size_bytes: int
    duration_seconds: int | None
    status: str
    rejection_reason: str | None = None
    uploaded_at: datetime

    class Config:
        from_attributes = True


class VideoClipListResponse(BaseModel):
    """Paginated list of clips for the developer portal."""

    items: list[VideoClipResponse]
    total: int


class FeedClipResponse(VideoClipResponse):
    """Public feed clip, with optional personalization fields."""

    developer_username: str | None = None
    recommendation_reason: str | None = None


class FeedListResponse(BaseModel):
    """Public discovery feed.

    ``ranker`` is ``jev``, ``rules`` or ``recency`` (see
    services/recommendations.py). ``personalized`` is true when at least one
    clip carries a ``recommendation_reason``.
    """

    items: list[FeedClipResponse]
    total: int
    personalized: bool = False
    ranker: str = "recency"
