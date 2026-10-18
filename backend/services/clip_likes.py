"""Like rows for gameplay clips. Counts are derived from the rows."""

from collections.abc import Iterable
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from models.clip_like import ClipLike


def counts_for_clips(db: Session, clip_ids: Iterable[UUID]) -> dict[UUID, int]:
    """clip_id -> how many gamers liked it. Clips with no likes are omitted."""
    ids = set(clip_ids)
    if not ids:
        return {}
    rows = (
        db.query(ClipLike.clip_id, func.count(ClipLike.user_id))
        .filter(ClipLike.clip_id.in_(ids))
        .group_by(ClipLike.clip_id)
        .all()
    )
    return {clip_id: count for clip_id, count in rows}


def liked_ids_for_user(db: Session, user_id: UUID, clip_ids: Iterable[UUID]) -> set[UUID]:
    """Which of these clips this gamer has a like row for."""
    ids = set(clip_ids)
    if not ids:
        return set()
    rows = (
        db.query(ClipLike.clip_id)
        .filter(ClipLike.user_id == user_id, ClipLike.clip_id.in_(ids))
        .all()
    )
    return {clip_id for (clip_id,) in rows}
