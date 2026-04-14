"""
/admin  — admin moderation endpoints.

Endpoints
---------
GET    /admin/games/pending          List games pending approval.
POST   /admin/games/{game_id}/approve  Approve a game.
POST   /admin/games/{game_id}/reject   Reject a game with a reason.
GET    /admin/clips/pending          List clips pending approval.
POST   /admin/clips/{clip_id}/approve  Approve a clip.
POST   /admin/clips/{clip_id}/reject   Reject a clip with a reason.
"""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from db.deps import get_db
from models.game import Game
from models.video_clip import VideoClip, CLIP_STATUS_ACTIVE, CLIP_STATUS_REJECTED
from models.user import User
from models.user_roles import UserRole
from models.developer_profile import DeveloperProfile

router = APIRouter(prefix="/admin", tags=["admin"])

ADMIN_ROLE_ID = 3


# ---------------------------------------------------------------------------
# Inline schemas
# ---------------------------------------------------------------------------

class PendingGameResponse(BaseModel):
    game_id: UUID
    developer_id: UUID
    title: str
    description: str | None
    platform: str
    demo_url: str | None
    cover_image_url: str | None = None
    status: str
    approval_status: str
    rejection_reason: str | None
    created_at: datetime
    developer_username: str
    studio_name: str | None

    class Config:
        from_attributes = True


class PendingClipResponse(BaseModel):
    clip_id: UUID
    game_id: UUID
    developer_id: UUID
    title: str
    playback_url: str
    file_size_bytes: int
    duration_seconds: float | None
    status: str
    uploaded_at: datetime
    game_title: str
    developer_username: str

    class Config:
        from_attributes = True


class AdminActionResponse(BaseModel):
    message: str
    game_id: UUID | None = None
    clip_id: UUID | None = None


class RejectRequest(BaseModel):
    rejection_reason: str


# ---------------------------------------------------------------------------
# Dependency: resolve & authorise admin
# ---------------------------------------------------------------------------

def require_admin(
    x_admin_id: str = Header(
        ...,
        alias="X-Admin-Id",
        description="UUID of the authenticated admin.",
    ),
    db: Session = Depends(get_db),
) -> UUID:
    """Validate admin identity and role."""
    try:
        admin_uuid = UUID(x_admin_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-Admin-Id header must be a valid UUID.",
        )

    role_row = (
        db.query(UserRole)
        .filter(UserRole.user_id == admin_uuid, UserRole.role_id == ADMIN_ROLE_ID)
        .first()
    )
    if role_row is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role required.",
        )
    return admin_uuid


# ---------------------------------------------------------------------------
# GET /admin/games/pending
# ---------------------------------------------------------------------------

@router.get(
    "/games/pending",
    response_model=list[PendingGameResponse],
    summary="List games pending approval",
)
def list_pending_games(
    admin_id: UUID = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[PendingGameResponse]:
    """Admin: list all games awaiting approval, oldest first."""
    rows = (
        db.query(Game, User, DeveloperProfile)
        .join(User, Game.developer_id == User.user_id)
        .outerjoin(DeveloperProfile, DeveloperProfile.user_id == User.user_id)
        .filter(Game.approval_status == "pending_approval")
        .order_by(Game.created_at.asc())
        .all()
    )
    return [
        PendingGameResponse(
            game_id=game.game_id,
            developer_id=game.developer_id,
            title=game.title,
            description=game.description,
            platform=game.platform,
            demo_url=game.demo_url,
            cover_image_url=game.cover_image_url,
            status=game.status,
            approval_status=game.approval_status,
            rejection_reason=game.rejection_reason,
            created_at=game.created_at,
            developer_username=user.username,
            studio_name=profile.studio_name if profile else None,
        )
        for game, user, profile in rows
    ]


# ---------------------------------------------------------------------------
# POST /admin/games/{game_id}/approve
# ---------------------------------------------------------------------------

@router.post(
    "/games/{game_id}/approve",
    response_model=AdminActionResponse,
    summary="Approve a game",
)
def approve_game(
    game_id: UUID,
    admin_id: UUID = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminActionResponse:
    """Admin: approve a pending game."""
    game = db.query(Game).filter(Game.game_id == game_id).first()
    if game is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found.")
    game.approval_status = "approved"
    game.rejection_reason = None
    db.commit()
    return AdminActionResponse(message="Game approved.", game_id=game_id)


# ---------------------------------------------------------------------------
# POST /admin/games/{game_id}/reject
# ---------------------------------------------------------------------------

@router.post(
    "/games/{game_id}/reject",
    response_model=AdminActionResponse,
    summary="Reject a game",
)
def reject_game(
    game_id: UUID,
    body: RejectRequest,
    admin_id: UUID = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminActionResponse:
    """Admin: reject a game with a reason."""
    game = db.query(Game).filter(Game.game_id == game_id).first()
    if game is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found.")
    game.approval_status = "rejected"
    game.rejection_reason = body.rejection_reason
    db.commit()
    return AdminActionResponse(message="Game rejected.", game_id=game_id)


# ---------------------------------------------------------------------------
# GET /admin/clips/pending
# ---------------------------------------------------------------------------

@router.get(
    "/clips/pending",
    response_model=list[PendingClipResponse],
    summary="List clips pending approval",
)
def list_pending_clips(
    admin_id: UUID = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[PendingClipResponse]:
    """Admin: list all clips awaiting approval, oldest first."""
    rows = (
        db.query(VideoClip, Game, User)
        .join(Game, VideoClip.game_id == Game.game_id)
        .join(User, VideoClip.developer_id == User.user_id)
        .filter(VideoClip.status == "pending_approval")
        .order_by(VideoClip.uploaded_at.asc())
        .all()
    )
    return [
        PendingClipResponse(
            clip_id=clip.clip_id,
            game_id=clip.game_id,
            developer_id=clip.developer_id,
            title=clip.title,
            playback_url=clip.playback_url,
            file_size_bytes=clip.file_size_bytes,
            duration_seconds=clip.duration_seconds,
            status=clip.status,
            uploaded_at=clip.uploaded_at,
            game_title=game.title,
            developer_username=user.username,
        )
        for clip, game, user in rows
    ]


# ---------------------------------------------------------------------------
# POST /admin/clips/{clip_id}/approve
# ---------------------------------------------------------------------------

@router.post(
    "/clips/{clip_id}/approve",
    response_model=AdminActionResponse,
    summary="Approve a clip",
)
def approve_clip(
    clip_id: UUID,
    admin_id: UUID = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminActionResponse:
    """Admin: approve a pending clip."""
    clip = db.query(VideoClip).filter(VideoClip.clip_id == clip_id).first()
    if clip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clip not found.")
    clip.status = CLIP_STATUS_ACTIVE
    db.commit()
    return AdminActionResponse(message="Clip approved.", clip_id=clip_id)


# ---------------------------------------------------------------------------
# POST /admin/clips/{clip_id}/reject
# ---------------------------------------------------------------------------

@router.post(
    "/clips/{clip_id}/reject",
    response_model=AdminActionResponse,
    summary="Reject a clip",
)
def reject_clip(
    clip_id: UUID,
    body: RejectRequest,
    admin_id: UUID = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminActionResponse:
    """Admin: reject a clip."""
    clip = db.query(VideoClip).filter(VideoClip.clip_id == clip_id).first()
    if clip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clip not found.")
    clip.status = CLIP_STATUS_REJECTED
    clip.rejection_reason = body.rejection_reason
    db.commit()
    return AdminActionResponse(message="Clip rejected.", clip_id=clip_id)
