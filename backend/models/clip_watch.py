import uuid

from sqlalchemy import CheckConstraint, Column, Float, ForeignKey, Index, String, TIMESTAMP
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base


class ClipWatchEvent(Base):
    """One slice of playback for a clip.

    Rows are append-only. Ranking sums ``watched_seconds`` over a recent
    window. The all-time sum is the per-clip aggregate. ``user_id`` is null
    for an anonymous viewer. ``client_hash`` is a keyed hash of the caller's
    IP. The rate limit counts an anonymous viewer by it. The raw IP is never
    stored.
    """

    __tablename__ = "clip_watch_events"
    __table_args__ = (
        CheckConstraint(
            "watched_seconds > 0",
            name="ck_clip_watch_events_positive",
        ),
        Index("ix_clip_watch_events_clip_created", "clip_id", "created_at"),
        Index(
            "ix_clip_watch_events_clip_client_created",
            "clip_id",
            "client_hash",
            "created_at",
        ),
    )

    event_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clip_id = Column(
        UUID(as_uuid=True),
        ForeignKey("video_clips.clip_id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    client_hash = Column(String(64), nullable=True)
    watched_seconds = Column(Float, nullable=False)
    created_at = Column(TIMESTAMP, server_default=func.now(), nullable=False)
