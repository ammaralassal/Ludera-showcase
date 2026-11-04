import uuid

from sqlalchemy import Column, ForeignKey, Index, String, TIMESTAMP, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base


class ClipView(Base):
    """One view of a clip: playback started once in one browser session.

    The client sends a random ``session_id`` that lives as long as the tab.
    The unique pair (clip_id, session_id) means replays, loops and repeat
    beacons in the same session never add a second view. ``user_id`` is null
    for an anonymous viewer.
    """

    __tablename__ = "clip_views"
    __table_args__ = (
        UniqueConstraint("clip_id", "session_id", name="uq_clip_views_clip_session"),
    )

    view_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    clip_id = Column(
        UUID(as_uuid=True),
        ForeignKey("video_clips.clip_id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="SET NULL"),
        nullable=True,
    )
    session_id = Column(String(64), nullable=False)
    created_at = Column(TIMESTAMP, server_default=func.now(), nullable=False)


class ClipClickThrough(Base):
    """A viewer followed a clip to its game page (``/game/[gameId]``).

    Append-only. ``source`` names the surface the click came from
    (feed, homepage, modal). ``user_id`` is null for an anonymous viewer.
    """

    __tablename__ = "clip_click_throughs"
    __table_args__ = (
        Index("ix_clip_click_throughs_clip_created", "clip_id", "created_at"),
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
    )
    source = Column(String(20), nullable=False)
    created_at = Column(TIMESTAMP, server_default=func.now(), nullable=False)
