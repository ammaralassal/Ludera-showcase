from datetime import datetime
from typing import Literal, Optional
from urllib.parse import urlparse
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

# Images only for now: the feed has no player for video posts yet.
# Keep in sync with frontend/lib/postsApi.ts (PostMediaType).
PostMediaType = Literal["image"]

POST_BODY_MAX_LENGTH = 2000
URL_MAX_LENGTH = 2048


class PostCreate(BaseModel):
    body: str = Field(..., max_length=POST_BODY_MAX_LENGTH)
    media_url: Optional[str] = Field(None, max_length=URL_MAX_LENGTH)
    media_type: Optional[PostMediaType] = None

    @field_validator("body")
    @classmethod
    def body_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Post text is required")
        return value

    @field_validator("media_url")
    @classmethod
    def validate_media_url(cls, value: Optional[str]) -> Optional[str]:
        """Blank -> no media; otherwise require an absolute http(s) URL."""
        if value is None:
            return None
        value = value.strip()
        if not value:
            return None
        parsed = urlparse(value)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError("Must be a valid http(s) URL")
        return value

    @model_validator(mode="after")
    def media_type_matches_url(self) -> "PostCreate":
        # media_type is meaningless without a URL, and an image is the only
        # kind of media a post can carry today.
        if self.media_url is None:
            self.media_type = None
        elif self.media_type is None:
            self.media_type = "image"
        return self


class PostAuthor(BaseModel):
    user_id: UUID
    username: str
    studio_name: str
    avatar_url: Optional[str]


class PostResponse(BaseModel):
    post_id: UUID
    body: str
    media_url: Optional[str]
    media_type: Optional[PostMediaType]
    published_at: datetime
    updated_at: datetime
    comments_count: int = 0
    author: PostAuthor


class PostListResponse(BaseModel):
    items: list[PostResponse]
    total: int
