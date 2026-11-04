from sqlalchemy import Column, ForeignKey, TIMESTAMP
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base


class ClipLike(Base):
    """One gamer liked one gameplay clip.

    The primary key is the pair, so the table cannot store the same like twice.
    The like count is the number of rows for a clip.
    """

    __tablename__ = "clip_likes"

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        primary_key=True,
    )
    clip_id = Column(
        UUID(as_uuid=True),
        ForeignKey("video_clips.clip_id", ondelete="CASCADE"),
        primary_key=True,
    )
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now(), nullable=False)
