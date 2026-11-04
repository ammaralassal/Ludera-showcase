"""
/games  -- game management endpoints.

Endpoints
---------
POST   /games/                    Create a new game (requires Developer role).
GET    /games/                    List approved games (public, optional developer_id filter).
GET    /games/my                  List the authenticated developer's games (any approval state).
GET    /games/search              Search approved games by title/platform/genre (public).
POST   /games/{game_id}/resubmit  Resubmit a rejected game for approval (developer).
GET    /games/{game_id}           Get a single game (public for approved, owner for pending/rejected).
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from db.deps import get_db
from models.game import Game
from models.user_roles import UserRole
from models.developer_profile import DeveloperProfile
from models.user import User
from schemas.game import GameCreate, GameResponse, GameSearchResult, Genre

router = APIRouter(prefix="/games", tags=["games"])

DEVELOPER_ROLE_ID = 2


def require_developer(
    x_developer_id: str = Header(
        ...,
        alias="X-Developer-Id",
        description="UUID of the authenticated developer.",
    ),
    db: Session = Depends(get_db),
) -> UUID:
    """Validate developer identity and role."""
    try:
        dev_uuid = UUID(x_developer_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-Developer-Id header must be a valid UUID.",
        )

    role_row = (
        db.query(UserRole)
        .filter(UserRole.user_id == dev_uuid, UserRole.role_id == DEVELOPER_ROLE_ID)
        .first()
    )
    if role_row is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Developer role required.",
        )
    return dev_uuid


@router.post(
    "/",
    response_model=GameResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a game",
)
def create_game(
    game_data: GameCreate,
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
) -> GameResponse:
    """Create a new game owned by the authenticated developer."""
    db_game = Game(
        developer_id=developer_id,
        approval_status="pending_approval",
        **game_data.model_dump(mode="json"),
    )
    db.add(db_game)
    db.commit()
    db.refresh(db_game)
    return db_game


@router.get(
    "/",
    response_model=list[GameResponse],
    summary="List games",
)
def list_games(
    developer_id: UUID | None = None,
    db: Session = Depends(get_db),
) -> list[GameResponse]:
    """Public: list all approved games, optionally filtered by developer_id."""
    query = db.query(Game).filter(Game.approval_status == "approved")
    if developer_id is not None:
        query = query.filter(Game.developer_id == developer_id)
    return query.order_by(Game.created_at.desc()).all()


@router.get(
    "/my",
    response_model=list[GameResponse],
    summary="List developer's own games",
)
def list_my_games(
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
) -> list[GameResponse]:
    """Developer: list all games owned by the authenticated developer regardless of approval status."""
    return (
        db.query(Game)
        .filter(Game.developer_id == developer_id)
        .order_by(Game.created_at.desc())
        .all()
    )


@router.get(
    "/search",
    response_model=list[GameSearchResult],
    summary="Search games",
)
def search_games(
    q: str | None = None,
    platform: str | None = None,
    genre: Genre | None = None,
    db: Session = Depends(get_db),
) -> list[GameSearchResult]:
    """Public: search approved games by title with optional platform and genre filters."""
    query = (
        db.query(Game, User, DeveloperProfile)
        .join(User, Game.developer_id == User.user_id)
        .outerjoin(DeveloperProfile, DeveloperProfile.user_id == User.user_id)
        .filter(Game.approval_status == "approved")
    )
    if q:
        query = query.filter(Game.title.ilike(f"%{q}%"))
    if platform:
        query = query.filter(Game.platform.ilike(platform))
    if genre:
        query = query.filter(Game.genre == genre.value)

    rows = query.order_by(Game.created_at.desc()).limit(50).all()

    return [
        GameSearchResult(
            game_id=game.game_id,
            developer_id=game.developer_id,
            title=game.title,
            description=game.description,
            platform=game.platform,
            genre=game.genre,
            demo_url=game.demo_url,
            cover_image_url=game.cover_image_url,
            status=game.status,
            created_at=game.created_at,
            developer_username=user.username,
            studio_name=profile.studio_name if profile else None,
        )
        for game, user, profile in rows
    ]


@router.post(
    "/{game_id}/resubmit",
    response_model=GameResponse,
    summary="Resubmit a rejected game for approval",
)
def resubmit_game(
    game_id: UUID,
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
) -> GameResponse:
    """Developer: resubmit a rejected game for admin approval."""
    game = (
        db.query(Game)
        .filter(Game.game_id == game_id, Game.developer_id == developer_id)
        .first()
    )
    if game is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Game not found.",
        )
    if game.approval_status != "rejected":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Game is not in rejected state.",
        )
    game.approval_status = "pending_approval"
    game.rejection_reason = None
    db.commit()
    db.refresh(game)
    return game


@router.get(
    "/{game_id}",
    response_model=GameResponse,
    summary="Get a game",
)
def get_game(
    game_id: UUID,
    x_developer_id: str | None = Header(default=None, alias="X-Developer-Id"),
    db: Session = Depends(get_db),
) -> GameResponse:
    """Get a single game by ID, with the owning developer's username and
    studio name joined in so the detail page can render dev attribution
    without a second round trip.

    Approved games are public. Non-approved games are only visible to the
    owning developer — a 404 is returned otherwise so we do not leak
    existence of pending/rejected games.
    """
    row = (
        db.query(Game, User, DeveloperProfile)
        .join(User, Game.developer_id == User.user_id)
        .outerjoin(DeveloperProfile, DeveloperProfile.user_id == User.user_id)
        .filter(Game.game_id == game_id)
        .first()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Game not found.",
        )

    game, user, profile = row

    if game.approval_status != "approved":
        is_owner = False
        if x_developer_id:
            try:
                is_owner = UUID(x_developer_id) == game.developer_id
            except ValueError:
                is_owner = False
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Game not found.",
            )

    return GameResponse(
        game_id=game.game_id,
        developer_id=game.developer_id,
        title=game.title,
        description=game.description,
        platform=game.platform,
        genre=game.genre,
        demo_url=game.demo_url,
        cover_image_url=game.cover_image_url,
        status=game.status,
        approval_status=game.approval_status,
        rejection_reason=game.rejection_reason,
        created_at=game.created_at,
        developer_username=user.username,
        studio_name=profile.studio_name if profile else None,
    )
