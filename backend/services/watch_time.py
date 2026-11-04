"""Clip watch events (CAP-54).

Each beacon is one row: who watched (optional), which clip, and how many
seconds since the previous beacon. Homepage trending and the public feed
sort by the sum of those seconds over ``RECENT_WATCH_WINDOW``, then by
``uploaded_at`` descending. A clip with no rows in the window sorts as zero,
so a catalog with no watch data stays newest-first.

See docs/recommendation-system.md.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Query, Session

from models.clip_watch import ClipWatchEvent
from models.video_clip import CLIP_STATUS_ACTIVE, VideoClip
from services.video_validation import MAX_DURATION_SECONDS

RECENT_WATCH_WINDOW = timedelta(days=7)
RANKER_WATCH = "watch"


def clamp_watched_seconds(raw: float, duration_seconds: int | None) -> float:
    """Clamp one beacon to ``[0, duration]``.

    A null duration has no measured length, so the cap is the upload maximum.
    One event still cannot claim more than a legal clip.
    """
    if not math.isfinite(raw) or raw <= 0:
        return 0.0
    if duration_seconds is None:
        cap = float(MAX_DURATION_SECONDS)
    else:
        cap = float(duration_seconds)
    if cap <= 0:
        return 0.0
    return min(raw, cap)


def record_watch(
    db: Session,
    clip: VideoClip,
    user_id: UUID | None,
    watched_seconds: float,
) -> ClipWatchEvent | None:
    """Store one clamped beacon. A zero result is not a row."""
    seconds = clamp_watched_seconds(watched_seconds, clip.duration_seconds)
    if seconds <= 0:
        return None
    event = ClipWatchEvent(
        clip_id=clip.clip_id,
        user_id=user_id,
        watched_seconds=seconds,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def aggregate_watch(db: Session, clip_id: UUID) -> tuple[float, int]:
    """All-time sum and row count. Ranking uses the recent window instead."""
    total, count = (
        db.query(
            func.coalesce(func.sum(ClipWatchEvent.watched_seconds), 0.0),
            func.count(ClipWatchEvent.event_id),
        )
        .filter(ClipWatchEvent.clip_id == clip_id)
        .one()
    )
    return float(total), int(count)


def _cutoff(now: datetime | None) -> datetime:
    moment = now or datetime.now(timezone.utc).replace(tzinfo=None)
    if moment.tzinfo is not None:
        moment = moment.astimezone(timezone.utc).replace(tzinfo=None)
    return moment - RECENT_WATCH_WINDOW


def has_recent_watch(db: Session, now: datetime | None = None) -> bool:
    cutoff = _cutoff(now)
    row = (
        db.query(ClipWatchEvent.event_id)
        .join(VideoClip, VideoClip.clip_id == ClipWatchEvent.clip_id)
        .filter(
            ClipWatchEvent.created_at >= cutoff,
            VideoClip.status == CLIP_STATUS_ACTIVE,
        )
        .first()
    )
    return row is not None


def with_recent_watch_order(query: Query, db: Session, now: datetime | None = None) -> Query:
    """Order clip rows by recent watch volume, then newest upload, then id.

    ``clip_id`` ascending matches the feed's existing tie break so pages stay
    stable when two clips share a timestamp and a volume.
    """
    volume = (
        db.query(
            ClipWatchEvent.clip_id.label("clip_id"),
            func.sum(ClipWatchEvent.watched_seconds).label("volume"),
        )
        .filter(ClipWatchEvent.created_at >= _cutoff(now))
        .group_by(ClipWatchEvent.clip_id)
        .subquery()
    )
    return (
        query.order_by(None)
        .outerjoin(volume, volume.c.clip_id == VideoClip.clip_id)
        .order_by(
            func.coalesce(volume.c.volume, 0).desc(),
            VideoClip.uploaded_at.desc(),
            VideoClip.clip_id.asc(),
        )
    )
