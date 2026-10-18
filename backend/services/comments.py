"""Comment counts for clip and post cards, one grouped query per page."""

from collections.abc import Iterable
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from models.comment import Comment


def _count_by(db: Session, column, ids: Iterable[UUID]) -> dict[UUID, int]:
    ids = set(ids)
    if not ids:
        return {}
    rows = (
        db.query(column, func.count(Comment.comment_id))
        .filter(column.in_(ids))
        .group_by(column)
        .all()
    )
    return {target_id: count for target_id, count in rows}


def count_for_clips(db: Session, clip_ids: Iterable[UUID]) -> dict[UUID, int]:
    """clip_id -> number of comments. Clips without comments are omitted."""
    return _count_by(db, Comment.clip_id, clip_ids)


def count_for_posts(db: Session, post_ids: Iterable[UUID]) -> dict[UUID, int]:
    """post_id -> number of comments. Posts without comments are omitted."""
    return _count_by(db, Comment.post_id, post_ids)
