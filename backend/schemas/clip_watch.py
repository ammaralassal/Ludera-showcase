from __future__ import annotations

import math
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class WatchEventCreate(BaseModel):
    watched_seconds: float = Field(
        description="Seconds played since the previous beacon, before clamping.",
    )

    @field_validator("watched_seconds")
    @classmethod
    def finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("watched_seconds must be a finite number")
        return value


class WatchEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    clip_id: UUID
    user_id: UUID | None
    watched_seconds: float
    created_at: datetime


class ClipWatchAggregate(BaseModel):
    clip_id: UUID
    watched_seconds: float
    event_count: int
