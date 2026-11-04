"""Watch beacons for gameplay clips.

POST /videos/{clip_id}/watch   Record seconds played. Auth is optional.
GET  /videos/{clip_id}/watch   All-time sum for one clip.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from db.deps import get_db, get_optional_user_strict
from models.user import User
from models.video_clip import CLIP_STATUS_ACTIVE, VideoClip
from schemas.clip_watch import ClipWatchAggregate, WatchEventCreate, WatchEventResponse
from services.watch_time import aggregate_watch, record_watch

router = APIRouter(prefix="/videos", tags=["watch"])


def _clip_or_404(db: Session, clip_id: UUID) -> VideoClip:
    clip = db.get(VideoClip, clip_id)
    if clip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clip not found.")
    return clip


@router.post(
    "/{clip_id}/watch",
    response_model=WatchEventResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record clip watch time",
    responses={204: {"description": "Clamped to zero seconds. Nothing stored."}},
)
def post_watch(
    clip_id: UUID,
    body: WatchEventCreate,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user_strict),
):
    clip = _clip_or_404(db, clip_id)
    if clip.status != CLIP_STATUS_ACTIVE:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clip not found.")
    event = record_watch(
        db,
        clip,
        user.user_id if user is not None else None,
        body.watched_seconds,
    )
    if event is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    return event


@router.get(
    "/{clip_id}/watch",
    response_model=ClipWatchAggregate,
    summary="Aggregate watch time for a clip",
)
def get_watch(clip_id: UUID, db: Session = Depends(get_db)) -> ClipWatchAggregate:
    _clip_or_404(db, clip_id)
    watched_seconds, event_count = aggregate_watch(db, clip_id)
    return ClipWatchAggregate(
        clip_id=clip_id,
        watched_seconds=watched_seconds,
        event_count=event_count,
    )
