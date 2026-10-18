import uuid

from sqlalchemy import CheckConstraint, Column, ForeignKey, Index, Text, TIMESTAMP
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base


class Comment(Base):
    """A flat (non-nested) comment on exactly one clip or one post.

    Two nullable FKs instead of a generic target_type/target_id pair, so the
    database enforces that the target exists and deletes comments with it.
    """

    __tablename__ = "comments"
    __table_args__ = (
        CheckConstraint(
            "(clip_id IS NULL) <> (post_id IS NULL)",
            name="ck_comments_exactly_one_target",
        ),
        # Thread listing (newest/oldest) and per-target counts.
        Index("ix_comments_clip_created", "clip_id", "created_at"),
        Index("ix_comments_post_created", "post_id", "created_at"),
    )

    comment_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    author_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clip_id = Column(
        UUID(as_uuid=True),
        ForeignKey("video_clips.clip_id", ondelete="CASCADE"),
        nullable=True,
    )
    post_id = Column(
        UUID(as_uuid=True),
        ForeignKey("posts.post_id", ondelete="CASCADE"),
        nullable=True,
    )
    body = Column(Text, nullable=False)
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now(), nullable=False)
