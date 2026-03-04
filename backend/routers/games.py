"""
/games  -- game management endpoints.

Endpoints
---------
POST   /games/           Create a new game (requires Developer role).
GET    /games/           List all games (public, optional developer_id filter).
GET    /games/{game_id}  Get a single game (public).
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from db.deps import get_db
from models.game import Game
from models.user_roles import UserRole
from schemas.game import GameCreate, GameResponse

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
    db_game = Game(developer_id=developer_id, **game_data.model_dump())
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
    """Public: list all games, optionally filtered by developer_id."""
    query = db.query(Game)
    if developer_id is not None:
        query = query.filter(Game.developer_id == developer_id)
    return query.order_by(Game.created_at.desc()).all()


@router.get(
    "/{game_id}",
    response_model=GameResponse,
    summary="Get a game",
)
def get_game(
    game_id: UUID,
    db: Session = Depends(get_db),
) -> GameResponse:
    """Public: get a single game by ID."""
    game = db.query(Game).filter(Game.game_id == game_id).first()
    if game is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Game not found.",
        )
    return game
