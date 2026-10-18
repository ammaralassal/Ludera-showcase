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
