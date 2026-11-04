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
    like_count: int = 0
    liked: bool = False

    class Config:
        from_attributes = True


class VideoClipListResponse(BaseModel):
    """Paginated list of clips for the developer portal."""

    items: list[VideoClipResponse]
    total: int


class FeedClipResponse(VideoClipResponse):
    """Public feed clip, with optional personalization fields."""

    developer_username: str | None = None
    # Genre of the clip's game; None for games created before genres existed
    genre: str | None = None
    recommendation_reason: str | None = None
    comments_count: int = 0


class FeedListResponse(BaseModel):
    """Public discovery feed.

    ``ranker`` is ``jev``, ``rules``, ``watch``, or ``recency``. ``watch`` is
    recent watch volume on the public feed. The others are the personalized
    rankers in services/recommendations.py. ``personalized`` is true when at
    least one clip carries a ``recommendation_reason``.
    """

    items: list[FeedClipResponse]
    total: int
    personalized: bool = False
    ranker: str = "recency"
    trace: FeedTrace | None = None


# ---------------------------------------------------------------------------
# Feed trace (?explain=true) — what the Jev demo drawer shows
# ---------------------------------------------------------------------------

class TraceStudio(BaseModel):
    user_id: UUID
    username: str
    followed: bool


class TraceGame(BaseModel):
    """One game in the ranked feed, with Jev's answers when Jev ranked it."""

    game_id: UUID
    title: str
    developer_id: UUID
    developer_username: str
    followed: bool
    rank: int  # 1-based position in this feed
    baseline_rank: int  # 1-based position in the newest-first feed
    bucket: str  # followed_game | saved | followed_studio | similar | other
    reason: str | None = None
    score: float | None = None  # 0–4
    level: int | None = None
    level_probabilities: list[float] = []
    similar: float | None = None  # 0–1
    closest: str | None = None
    closest_probabilities: dict[str, float] = {}


class FeedTrace(BaseModel):
    source: str  # live | cached | fallback | recency
    ranker: str
    model: str | None = None
    latency_ms: int | None = None
    decisions: int | None = None
    cost_usd: float | None = None
    fallback_reason: str | None = None
    viewer_username: str | None = None
    references: list[str] = []
    level_names: list[str] = []
    similar_min_probability: float
    similar_min_score: float
    studios: list[TraceStudio] = []
    games: list[TraceGame] = []
    generated_at: datetime


FeedListResponse.model_rebuild()
