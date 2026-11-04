"""A player's saved games.

PUT and DELETE are safe to retry. A second save returns the row that is
already there. A second remove still answers 204.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from db.deps import get_db, require_current_user
from models.developer_profile import DeveloperProfile
from models.game import Game
from models.user import User
from models.users_game_list import UsersGameList
from schemas.library import LibraryGame, LibrarySave, LibraryStatus

router = APIRouter(prefix="/library", tags=["library"])


def _approved_game_or_404(db: Session, game_id: UUID) -> Game:
    game = db.get(Game, game_id)
    if game is None or game.approval_status != "approved":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found.")
    return game


def _row(db: Session, user_id: UUID, game_id: UUID) -> UsersGameList | None:
    return db.get(UsersGameList, (user_id, game_id))


def _save_body(row: UsersGameList) -> LibrarySave:
    return LibrarySave(game_id=row.game_id, saved=True, saved_at=row.saved_at)


@router.get("", response_model=list[LibraryGame], summary="List games you saved")
def list_saved_games(
    user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
) -> list[LibraryGame]:
    rows = (
        db.query(UsersGameList, Game, User, DeveloperProfile)
        .join(Game, Game.game_id == UsersGameList.game_id)
        .join(User, User.user_id == Game.developer_id)
        .outerjoin(DeveloperProfile, DeveloperProfile.user_id == User.user_id)
        .filter(
            UsersGameList.user_id == user.user_id,
            Game.approval_status == "approved",
        )
        .order_by(UsersGameList.saved_at.desc(), Game.title)
        .all()
    )
    return [
        LibraryGame(
            game_id=game.game_id,
            title=game.title,
            cover_image_url=game.cover_image_url,
            developer_username=developer.username,
            studio_name=profile.studio_name if profile else None,
            saved_at=entry.saved_at,
        )
        for entry, game, developer, profile in rows
    ]


@router.get(
    "/games/{game_id}",
    response_model=LibraryStatus,
    summary="Whether you saved this game",
)
def saved_status(
    game_id: UUID,
    user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
) -> LibraryStatus:
    return LibraryStatus(saved=_row(db, user.user_id, game_id) is not None)


@router.put(
    "/games/{game_id}",
    response_model=LibrarySave,
    summary="Save a game to your library",
)
def save_game(
    game_id: UUID,
    response: Response,
    user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
) -> LibrarySave:
    _approved_game_or_404(db, game_id)
    existing = _row(db, user.user_id, game_id)
    if existing is not None:
        return _save_body(existing)

    row = UsersGameList(user_id=user.user_id, game_id=game_id)
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = _row(db, user.user_id, game_id)
        if existing is None:
            raise
        return _save_body(existing)
    db.refresh(row)
    response.status_code = status.HTTP_201_CREATED
    return _save_body(row)


@router.delete(
    "/games/{game_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a game from your library",
)
def unsave_game(
    game_id: UUID,
    user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
) -> Response:
    row = _row(db, user.user_id, game_id)
    if row is not None:
        db.delete(row)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
