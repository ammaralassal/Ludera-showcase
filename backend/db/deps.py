from typing import Optional
from uuid import UUID

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from db.database import SessionLocal
from models.user import User

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _active_user_from_header(x_user_id: Optional[str], db: Session) -> Optional[User]:
    """None when the header is absent. 401 when it is present but not an active user."""
    if x_user_id is None:
        return None
    try:
        user_uuid = UUID(x_user_id) if x_user_id else None
    except ValueError:
        user_uuid = None

    user = db.get(User, user_uuid) if user_uuid else None
    if user is None or user.is_active is False:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in to continue.",
        )
    return user


def optional_current_user(
    x_user_id: Optional[str] = Header(
        None,
        alias="X-User-Id",
        description="UUID of the signed-in user (demo auth until JWT lands). Omit for an anonymous viewer.",
    ),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """The signed-in user, or None when X-User-Id is absent."""
    return _active_user_from_header(x_user_id, db)


def require_current_user(
    x_user_id: Optional[str] = Header(
        None,
        alias="X-User-Id",
        description="UUID of the signed-in user (demo auth until JWT lands).",
    ),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the signed-in user from X-User-Id, or 401.

    A missing header is a 401 too (not FastAPI's default 422), so clients can
    treat every auth failure the same way.
    """
    user = _active_user_from_header(x_user_id, db)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in to continue.",
        )
    return user
