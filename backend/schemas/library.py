from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class LibraryStatus(BaseModel):
    saved: bool


class LibrarySave(BaseModel):
    game_id: UUID
    saved: bool
    saved_at: datetime


class LibraryGame(BaseModel):
    game_id: UUID
    title: str
    cover_image_url: str | None
    developer_username: str
    studio_name: str | None
    saved_at: datetime
