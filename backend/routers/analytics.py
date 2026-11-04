"""Clip analytics (CAP-52).

POST /videos/{clip_id}/view            Record a view. Once per clip per session. Auth optional.
POST /videos/{clip_id}/click-through   Record a clip -> game page click. Auth optional.
GET  /developer/analytics              The signed-in developer's own studio report.

The report never takes a developer id from the request: it is always the
caller from the Bearer token, so a studio can only read its own numbers.
Players without the developer role get 403.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from db.deps import get_db, get_optional_user_strict, require_role
from models.user import User
from models.video_clip import CLIP_STATUS_ACTIVE, VideoClip
from schemas.clip_analytics import (
    ClickThroughCreate,
    ClickThroughResponse,
    ClipViewCreate,
    ClipViewResponse,
    StudioAnalytics,
)
from services.clip_analytics import record_click_through, record_view, studio_analytics

router = APIRouter(tags=["analytics"])


def _active_clip_or_404(db: Session, clip_id: UUID) -> VideoClip:
    clip = db.get(VideoClip, clip_id)
    if clip is None or clip.status != CLIP_STATUS_ACTIVE:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clip not found.")
    return clip


@router.post(
    "/videos/{clip_id}/view",
    response_model=ClipViewResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record a clip view (once per session)",
)
def post_view(
    clip_id: UUID,
    body: ClipViewCreate,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user_strict),
) -> ClipViewResponse:
    clip = _active_clip_or_404(db, clip_id)
    counted = record_view(
        db,
        clip.clip_id,
        body.session_id,
        user.user_id if user is not None else None,
    )
    return ClipViewResponse(clip_id=clip.clip_id, counted=counted)


@router.post(
    "/videos/{clip_id}/click-through",
    response_model=ClickThroughResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record a click from a clip to its game page",
)
def post_click_through(
    clip_id: UUID,
    body: ClickThroughCreate | None = None,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user_strict),
) -> ClickThroughResponse:
    clip = _active_clip_or_404(db, clip_id)
    source = body.source if body is not None else "other"
    record_click_through(db, clip.clip_id, source, user.user_id if user is not None else None)
    return ClickThroughResponse(clip_id=clip.clip_id, game_id=clip.game_id, source=source)


@router.get(
    "/developer/analytics",
    response_model=StudioAnalytics,
    summary="The signed-in studio's clip analytics",
)
def get_studio_analytics(
    developer: User = Depends(require_role("developer")),
    db: Session = Depends(get_db),
) -> StudioAnalytics:
    return studio_analytics(db, developer.user_id)
