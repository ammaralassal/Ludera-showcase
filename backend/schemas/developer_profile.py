from pydantic import BaseModel, Field, HttpUrl
from uuid import UUID
from datetime import datetime
from typing import Optional


class DeveloperProfileCreate(BaseModel):
    # Optional and ignored: the profile is always created for the signed-in user.
    user_id: Optional[UUID] = None
    studio_name: str = Field(..., min_length=3, max_length=50)
    bio: Optional[str] = Field(None, max_length=500)
    steam_url: Optional[str] = None
    itch_url: Optional[str] = None
    twitter_url: Optional[str] = None
    avatar_url: Optional[str] = None
    banner_url: Optional[str] = None


class DeveloperProfileUpdate(BaseModel):
    studio_name: Optional[str] = Field(None, min_length=3, max_length=50)
    bio: Optional[str] = Field(None, max_length=500)
    steam_url: Optional[str] = None
    itch_url: Optional[str] = None
    twitter_url: Optional[str] = None
    avatar_url: Optional[str] = None
    banner_url: Optional[str] = None


class DeveloperProfileResponse(BaseModel):
    profile_id: UUID
    user_id: UUID
    studio_name: str
    bio: Optional[str]
    steam_url: Optional[str]
    itch_url: Optional[str]
    twitter_url: Optional[str]
    avatar_url: Optional[str]
    banner_url: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True
