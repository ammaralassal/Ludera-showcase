"""
FastAPI dependencies shared by the routers.

- get_db:            a database session per request
- get_current_user:  the user from the `Authorization: Bearer <token>` header (401 otherwise)
- get_optional_user: same, but None for anonymous callers and bad tokens
- get_optional_user_strict: None for anonymous callers, 401 for a bad token
- require_role(...): get_current_user + a role check (403 otherwise)
"""

from __future__ import annotations

from collections.abc import Callable
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from core.security import ROLE_IDS, decode_access_token
from db.database import SessionLocal
from models.user import User
from models.user_roles import UserRole


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# auto_error=False so we can return our own 401 message (FastAPI's default is 403).
_bearer = HTTPBearer(auto_error=False)


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _user_from_token(token: str, db: Session) -> User:
    try:
        claims = decode_access_token(token)
    except jwt.ExpiredSignatureError:
        raise _unauthorized("Token has expired. Please log in again.")
    except jwt.InvalidTokenError:
        raise _unauthorized("Invalid token.")

    try:
        user_id = UUID(str(claims["sub"]))
    except ValueError:
        raise _unauthorized("Invalid token.")

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise _unauthorized("Invalid token.")
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    """The signed-in user. 401 when the token is missing, expired, or not valid."""
    if credentials is None:
        raise _unauthorized("Not authenticated.")
    return _user_from_token(credentials.credentials, db)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User | None:
    """The signed-in user, or None for anonymous callers (public endpoints)."""
    if credentials is None:
        return None
    try:
        return _user_from_token(credentials.credentials, db)
    except HTTPException:
        return None


def get_optional_user_strict(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User | None:
    """The signed-in user, None with no token, and 401 for a token that is not valid."""
    if credentials is None:
        return None
    return _user_from_token(credentials.credentials, db)


def require_role(role: str) -> Callable[..., User]:
    """Dependency factory: the signed-in user, who must have `role` (403 otherwise).

    Roles are checked against the database on every request, so removing a
    role takes effect immediately even for tokens that were already issued.
    """
    role_id = ROLE_IDS[role]  # fails at startup on a typo, not at request time

    def dependency(
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> User:
        has_role = (
            db.query(UserRole)
            .filter(UserRole.user_id == user.user_id, UserRole.role_id == role_id)
            .first()
            is not None
        )
        if not has_role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"{role.capitalize()} role required.",
            )
        return user

    return dependency
