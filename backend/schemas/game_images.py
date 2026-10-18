from pydantic import BaseModel
from uuid import UUID
from datetime import datetime
from typing import Optional


class GameImageCreate(BaseModel):
    image_url: str
    alt_text: Optional[str] = None
    display_order: int = 0
    is_cover: bool = False


class GameImageResponse(BaseModel):
    image_id: UUID
    game_id: UUID
    image_url: str
    alt_text: Optional[str] = None
    display_order: int
    is_cover: bool
    created_at: datetime

    class Config:
        from_attributes = True