from pydantic import BaseModel
from uuid import UUID
from datetime import datetime

class FollowResponse(BaseModel):
    follower_id: UUID
    followed_id: UUID
    created_at: datetime

    class Config:
        from_attributes = True

class FollowUserResponse(BaseModel):
    user_id: UUID
    username: str
    email: str
    created_at: datetime

    class Config:
        from_attributes = True

class FollowersCountResponse(BaseModel):
    followers_count: int
    following_count: int


class GameFollowResponse(BaseModel):
    user_id: UUID
    game_id: UUID
    created_at: datetime

    class Config:
        from_attributes = True
