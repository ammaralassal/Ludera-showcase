from pydantic import BaseModel
from uuid import UUID
from datetime import datetime
from typing import Optional


class GameVideoCreate(BaseModel):
    video_url: str
    thumbnail_url: Optional[str] = None
    platform: Optional[str] = None
    display_order: int = 0


class GameVideoResponse(BaseModel):
    video_id: UUID
    game_id: UUID
    video_url: str
    thumbnail_url: Optional[str] = None
    platform: Optional[str] = None
    display_order: int
    created_at: datetime

    class Config:
        from_attributes = True