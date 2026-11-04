"""Like and unlike a gameplay clip.

PUT    /videos/{clip_id}/like   Like a clip. A repeat like leaves the one row in place.
DELETE /videos/{clip_id}/like   Unlike a clip. Removes the row. A second unlike is a no-op.
GET    /me/likes                Clips the signed-in gamer has liked, newest first.

Identity is require_current_user (X-User-Id until JWT replaces that one dependency).
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from db.deps import get_db, require_current_user
from models.clip_like import ClipLike
from models.game import Game
from models.user import User
from models.video_clip import CLIP_STATUS_ACTIVE, VideoClip
from schemas.clip_like import ClipLikeState, LikedClipItem, LikedClipListResponse
from services.clip_likes import counts_for_clips, liked_ids_for_user

router = APIRouter(tags=["likes"])


def _active_clip_or_404(db: Session, clip_id: UUID) -> VideoClip:
    clip = (
        db.query(VideoClip)
        .filter(VideoClip.clip_id == clip_id, VideoClip.status == CLIP_STATUS_ACTIVE)
        .first()
    )
    if clip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clip not found.")
    return clip


def _find(db: Session, user_id: UUID, clip_id: UUID) -> ClipLike | None:
    return (
        db.query(ClipLike)
        .filter(ClipLike.user_id == user_id, ClipLike.clip_id == clip_id)
        .one_or_none()
    )


def _state(db: Session, clip_id: UUID, user_id: UUID) -> ClipLikeState:
    return ClipLikeState(
        clip_id=clip_id,
        liked=clip_id in liked_ids_for_user(db, user_id, [clip_id]),
        like_count=counts_for_clips(db, [clip_id]).get(clip_id, 0),
    )


@router.put(
    "/videos/{clip_id}/like",
    response_model=ClipLikeState,
    summary="Like a gameplay clip",
)
def like_clip(
    clip_id: UUID,
    user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
) -> ClipLikeState:
    _active_clip_or_404(db, clip_id)
    if _find(db, user.user_id, clip_id) is None:
        db.add(ClipLike(user_id=user.user_id, clip_id=clip_id))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
    return _state(db, clip_id, user.user_id)


@router.delete(
    "/videos/{clip_id}/like",
    response_model=ClipLikeState,
    summary="Unlike a gameplay clip",
)
def unlike_clip(
    clip_id: UUID,
    user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
) -> ClipLikeState:
    _active_clip_or_404(db, clip_id)
    existing = _find(db, user.user_id, clip_id)
    if existing is not None:
        db.delete(existing)
        db.commit()
    return _state(db, clip_id, user.user_id)


@router.get(
    "/me/likes",
    response_model=LikedClipListResponse,
    summary="List clips the signed-in gamer has liked",
)
def list_my_likes(
    user: User = Depends(require_current_user),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
) -> LikedClipListResponse:
    base = (
        db.query(ClipLike, VideoClip, Game.title, User.username)
        .join(VideoClip, VideoClip.clip_id == ClipLike.clip_id)
        .join(Game, Game.game_id == VideoClip.game_id)
        .join(User, User.user_id == VideoClip.developer_id)
        .filter(ClipLike.user_id == user.user_id, VideoClip.status == CLIP_STATUS_ACTIVE)
    )
    total = base.count()
    rows = (
        base.order_by(ClipLike.created_at.desc(), ClipLike.clip_id)
        .offset(offset)
        .limit(limit)
        .all()
    )
    counts = counts_for_clips(db, [clip.clip_id for _like, clip, _title, _name in rows])
    items = [
        LikedClipItem(
            clip_id=clip.clip_id,
            game_id=clip.game_id,
            title=clip.title,
            playback_url=clip.playback_url,
            game_title=game_title,
            developer_username=developer_username,
            like_count=counts.get(clip.clip_id, 0),
            liked_at=like.created_at,
        )
        for like, clip, game_title, developer_username in rows
    ]
    return LikedClipListResponse(items=items, total=total)
