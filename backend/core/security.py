"""
Password hashing and JWT helpers.

- Passwords are hashed with argon2 through passlib. Plain-text passwords are
  never stored.
- Access tokens are signed JWTs. The secret and expiry come from the
  environment (see backend/.env.example).
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt
from passlib.context import CryptContext

_pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

JWT_ALGORITHM = "HS256"

# Role names used in tokens and in require_role(); ids match the seeded roles table.
ROLE_IDS: dict[str, int] = {"player": 1, "developer": 2, "admin": 3}
_ROLE_NAMES: dict[int, str] = {role_id: name for name, role_id in ROLE_IDS.items()}
_ROLE_PRIORITY = ["admin", "developer", "player"]


# ---------------------------------------------------------------------------
# Passwords
# ---------------------------------------------------------------------------

def hash_password(password: str) -> str:
    return _pwd_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _pwd_context.verify(password, password_hash)
    except (ValueError, TypeError):
        # Not a recognised hash (e.g. a legacy plain-text value).
        return False


def is_password_hash(value: str | None) -> bool:
    """True if `value` is already a hash this app understands."""
    if not value:
        return False
    return _pwd_context.identify(value, required=False) is not None


# A real hash of a random string. Used so that a login for an unknown email
# takes as long as a login with a wrong password (no user enumeration by timing).
_DUMMY_HASH = hash_password("not-a-real-password")


def verify_dummy_password(password: str) -> None:
    verify_password(password, _DUMMY_HASH)


# ---------------------------------------------------------------------------
# Roles
# ---------------------------------------------------------------------------

def role_names(role_ids: list[int]) -> list[str]:
    return [_ROLE_NAMES[r] for r in role_ids if r in _ROLE_NAMES]


def primary_role(role_ids: list[int]) -> str:
    """The highest role a user has: admin > developer > player."""
    names = set(role_names(role_ids))
    for name in _ROLE_PRIORITY:
        if name in names:
            return name
    return "player"


# ---------------------------------------------------------------------------
# JWT
# ---------------------------------------------------------------------------

def _secret_key() -> str:
    secret = os.getenv("JWT_SECRET_KEY")
    if not secret:
        raise RuntimeError(
            "JWT_SECRET_KEY is not set. Copy backend/.env.example to backend/.env "
            "and set a long random value."
        )
    return secret


def require_jwt_secret() -> None:
    """Called at startup so a missing JWT_SECRET_KEY stops the server with a
    clear message instead of failing later on the first login."""
    _secret_key()


def token_expiry_minutes() -> int:
    return int(os.getenv("JWT_EXPIRE_MINUTES", "60"))


def create_access_token(user_id: UUID, role: str, expires_minutes: int | None = None) -> str:
    minutes = token_expiry_minutes() if expires_minutes is None else expires_minutes
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=minutes),
    }
    return jwt.encode(payload, _secret_key(), algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    """Return the token's claims. Raises jwt.InvalidTokenError (incl. expired)."""
    return jwt.decode(
        token,
        _secret_key(),
        algorithms=[JWT_ALGORITHM],
        options={"require": ["sub", "exp"]},
    )
