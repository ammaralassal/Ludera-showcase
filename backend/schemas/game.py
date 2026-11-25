from enum import Enum
from urllib.parse import urlparse
from pydantic import BaseModel, field_validator
from uuid import UUID
from datetime import datetime


class Genre(str, Enum):
    """Fixed genre list. The frontend mirrors it in lib/genres.ts."""

    ACTION = "Action"
    ADVENTURE = "Adventure"
    RPG = "RPG"
    HORROR = "Horror"
    PUZZLE = "Puzzle"
    STRATEGY = "Strategy"
    SIMULATION = "Simulation"
    PLATFORMER = "Platformer"
    COZY = "Cozy"
    RACING = "Racing"


class GameCreate(BaseModel):
    title: str
    description: str | None = None
    platform: str
    genre: Genre
    demo_url: str | None = None
    cover_image_url: str | None = None
    status: str = "in_development"

    @field_validator("demo_url")
    @classmethod
    def demo_url_is_web_link(cls, value: str | None) -> str | None:
        """The game page links to or embeds this URL, so only allow http(s)."""
        if value is None or not value.strip():
            return None
        value = value.strip()
        parsed = urlparse(value)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError("demo_url must be an http(s) URL")
        return value

class GameResponse(BaseModel):
    game_id: UUID
    developer_id: UUID
    title: str
    description: str | None
    platform: str
    genre: str | None = None
    demo_url: str | None
    cover_image_url: str | None = None
    status: str
    approval_status: str
    rejection_reason: str | None = None
    funding_goal_cents: int | None = None
    created_at: datetime
    # Populated only by GET /games/{id} (joined from User + DeveloperProfile);
    # other endpoints leave these None.
    developer_username: str | None = None
    studio_name: str | None = None

    class Config:
        from_attributes = True


class GameSearchResult(BaseModel):
    game_id: UUID
    developer_id: UUID
    title: str
    description: str | None
    platform: str
    genre: str | None = None
    demo_url: str | None
    cover_image_url: str | None = None
    status: str
    created_at: datetime
    developer_username: str
    studio_name: str | None

    class Config:
        from_attributes = True
