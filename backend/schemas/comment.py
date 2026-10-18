from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

# Keep in sync with frontend/lib/commentsApi.ts
COMMENT_BODY_MAX_LENGTH = 1000
CommentOrder = Literal["newest", "oldest"]


class CommentCreate(BaseModel):
    body: str = Field(..., max_length=COMMENT_BODY_MAX_LENGTH)

    @field_validator("body")
    @classmethod
    def body_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Comment can't be empty")
        return value


class CommentAuthor(BaseModel):
    user_id: UUID
    username: str
    display_name: str
    avatar_url: Optional[str]


class CommentResponse(BaseModel):
    comment_id: UUID
    clip_id: Optional[UUID]
    post_id: Optional[UUID]
    body: str
    created_at: datetime
    author: CommentAuthor


class CommentListResponse(BaseModel):
    items: list[CommentResponse]
    total: int
    order: CommentOrder
