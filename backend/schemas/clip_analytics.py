from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from schemas.donation import RecentDonation

ClickThroughSource = Literal["feed", "homepage", "modal", "other"]


class ClipViewCreate(BaseModel):
    session_id: str = Field(
        min_length=8,
        max_length=64,
        pattern=r"^[A-Za-z0-9_-]+$",
        description="Random id for the viewer's browser session. One view per clip per session.",
    )


class ClipViewResponse(BaseModel):
    clip_id: UUID
    counted: bool = Field(description="False when this session already viewed the clip.")


class ClickThroughCreate(BaseModel):
    source: ClickThroughSource = "other"


class ClickThroughResponse(BaseModel):
    clip_id: UUID
    game_id: UUID
    source: ClickThroughSource


class AnalyticsTotals(BaseModel):
    games: int
    clips: int
    views: int
    likes: int
    watch_seconds: float
    click_throughs: int
    click_through_rate: float | None = Field(
        description="click_throughs / views. Null when there are no views."
    )
    # Donations (CAP-53). Completed donations only.
    raised_cents: int = 0
    donations: int = 0
    donors: int = 0


class GameAnalytics(BaseModel):
    game_id: UUID
    title: str
    approval_status: str
    clips: int
    views: int
    likes: int
    watch_seconds: float
    click_throughs: int
    funding_goal_cents: int | None = None
    raised_cents: int = 0
    donations: int = 0
    donors: int = 0


class ClipAnalytics(BaseModel):
    clip_id: UUID
    game_id: UUID
    game_title: str
    title: str
    status: str
    playback_url: str
    duration_seconds: int | None
    uploaded_at: datetime
    views: int
    likes: int
    watch_seconds: float
    click_throughs: int
    click_through_rate: float | None


class StudioAnalytics(BaseModel):
    totals: AnalyticsTotals
    games: list[GameAnalytics]
    clips: list[ClipAnalytics]
    recent_donations: list[RecentDonation] = []
