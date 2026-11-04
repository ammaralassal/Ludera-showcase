from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class ClipLikeState(BaseModel):
    clip_id: UUID
    liked: bool
    like_count: int


class LikedClipItem(BaseModel):
    clip_id: UUID
    game_id: UUID
    title: str
    playback_url: str
    game_title: str
    developer_username: str
    like_count: int
    liked_at: datetime


class LikedClipListResponse(BaseModel):
    items: list[LikedClipItem]
    total: int
