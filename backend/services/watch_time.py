"""Clip watch events (CAP-54).

Each beacon is one row: who watched (optional), which clip, and how many
seconds since the previous beacon. Homepage trending and the public feed
sort by the sum of those seconds over ``RECENT_WATCH_WINDOW``, then by
``uploaded_at`` descending. A clip with no rows in the window sorts as zero,
so a catalog with no watch data stays newest-first.

Each viewer has a budget per clip: ``WATCH_RATE_MULTIPLIER`` times the clip's
length over ``WATCH_RATE_WINDOW``. A signed-in viewer is counted by user id,
an anonymous one by a hash of their IP. A beacon past the budget is trimmed
to what is left, or dropped when nothing is left, so a script in a loop
cannot push a clip up trending.

See docs/recommendation-system.md.
"""

from __future__ import annotations

import hashlib
import hmac
import math
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Query, Session

from core.security import _secret_key
from models.clip_watch import ClipWatchEvent
from models.video_clip import CLIP_STATUS_ACTIVE, VideoClip
from services.video_validation import MAX_DURATION_SECONDS

RECENT_WATCH_WINDOW = timedelta(days=7)
RANKER_WATCH = "watch"

WATCH_RATE_WINDOW = timedelta(hours=1)
WATCH_RATE_MULTIPLIER = 2


def _clip_cap(duration_seconds: int | None) -> float:
    """A null duration has no measured length, so the cap is the upload maximum."""
    if duration_seconds is None:
        return float(MAX_DURATION_SECONDS)
    return max(float(duration_seconds), 0.0)


def clamp_watched_seconds(raw: float, duration_seconds: int | None) -> float:
    """Clamp one beacon to ``[0, duration]``.

    One event cannot claim more than a legal clip.
    """
    if not math.isfinite(raw) or raw <= 0:
        return 0.0
    return min(raw, _clip_cap(duration_seconds))


def hash_client(ip: str | None) -> str:
    """Keyed hash of the caller's IP, so the table never holds the raw address."""
    key = _secret_key().encode()
    return hmac.new(key, (ip or "unknown").encode(), hashlib.sha256).hexdigest()


def _utc_now(now: datetime | None) -> datetime:
    moment = now or datetime.now(timezone.utc).replace(tzinfo=None)
    if moment.tzinfo is not None:
        moment = moment.astimezone(timezone.utc).replace(tzinfo=None)
    return moment


def remaining_watch_budget(
    db: Session,
    clip: VideoClip,
    user_id: UUID | None,
    client_hash: str | None,
    now: datetime | None = None,
) -> float:
    """Seconds this viewer can still add to this clip in the current window.

    Anonymous rows are counted by ``client_hash`` alone, so a signed-in viewer
    on the same network does not use up anyone else's budget.
    """
    budget = WATCH_RATE_MULTIPLIER * _clip_cap(clip.duration_seconds)
    query = db.query(func.coalesce(func.sum(ClipWatchEvent.watched_seconds), 0.0)).filter(
        ClipWatchEvent.clip_id == clip.clip_id,
        ClipWatchEvent.created_at >= _utc_now(now) - WATCH_RATE_WINDOW,
    )
    if user_id is not None:
        query = query.filter(ClipWatchEvent.user_id == user_id)
    else:
        query = query.filter(
            ClipWatchEvent.user_id.is_(None),
            ClipWatchEvent.client_hash == client_hash,
        )
    used = float(query.scalar())
    return max(budget - used, 0.0)


def record_watch(
    db: Session,
    clip: VideoClip,
    user_id: UUID | None,
    watched_seconds: float,
    client_hash: str | None = None,
) -> ClipWatchEvent | None:
    """Store one beacon, clamped to the clip and to the viewer's budget.

    A zero result is not a row.
    """
    seconds = clamp_watched_seconds(watched_seconds, clip.duration_seconds)
    if seconds <= 0:
        return None
    seconds = min(seconds, remaining_watch_budget(db, clip, user_id, client_hash))
    if seconds <= 0:
        return None
    event = ClipWatchEvent(
        clip_id=clip.clip_id,
        user_id=user_id,
        client_hash=client_hash,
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
    return _utc_now(now) - RECENT_WATCH_WINDOW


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
