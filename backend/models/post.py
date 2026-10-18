import uuid

from sqlalchemy import Column, ForeignKey, Index, String, Text, TIMESTAMP
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base

POST_MEDIA_IMAGE = "image"


class Post(Base):
    """A studio update, shown in the mixed /feed and on the game page Posts tab."""

    __tablename__ = "posts"
    __table_args__ = (
        # Per-studio lists (game page Posts tab), newest first.
        Index("ix_posts_developer_created", "developer_id", "created_at"),
    )

    post_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    developer_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
        comment="The developer account that authored the post.",
    )
    body = Column(Text, nullable=False)
    media_url = Column(Text, nullable=True)
    media_type = Column(
        String(10),
        nullable=True,
        comment="image | NULL. Set exactly when media_url is set.",
    )
    # Timezone-aware so the API emits an explicit offset; the frontend parses
    # these with new Date() and merges them with clips by recency.
    created_at = Column(
        TIMESTAMP(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )
    updated_at = Column(
        TIMESTAMP(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
