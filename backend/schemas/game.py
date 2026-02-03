from pydantic import BaseModel
from uuid import UUID
from datetime import datetime

class GameCreate(BaseModel):
    title: str
    description: str | None
    platform: str
    demo_url: str
    status: str

class GameResponse(BaseModel):
    game_id: UUID
    developer_id: UUID
    title: str
    description: str | None
    platform: str
    demo_url: str
    status: str
    created_at: datetime

    class Config:
        from_attributes = True
