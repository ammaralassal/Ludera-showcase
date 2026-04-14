from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class GameWithDeveloper(BaseModel):
    game_id: UUID
    developer_id: UUID
    title: str
    description: str | None
    platform: str
    demo_url: str | None
    cover_image_url: str | None = None
    status: str
    created_at: datetime
    developer_username: str
    studio_name: str | None
    clip_count: int

    class Config:
        from_attributes = True


class ClipWithGame(BaseModel):
    clip_id: UUID
    game_id: UUID
    developer_id: UUID
    title: str
    playback_url: str
    file_size_bytes: int
    duration_seconds: int | None
    status: str
    uploaded_at: datetime
    game_title: str
    developer_username: str

    class Config:
        from_attributes = True


class DeveloperCard(BaseModel):
    user_id: UUID
    username: str
    studio_name: str
    bio: str | None
    avatar_url: str | None

    class Config:
        from_attributes = True


class HomepageResponse(BaseModel):
    hero_carousel: list[GameWithDeveloper]
    trending_clips: list[ClipWithGame]
    new_and_trending: list[GameWithDeveloper]
    recently_added: list[GameWithDeveloper]
    featured_developers: list[DeveloperCard]
    categories: list[str]
