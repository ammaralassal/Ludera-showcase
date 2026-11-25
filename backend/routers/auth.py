"""
/auth -- sign-up and login.

POST /auth/register  Create an account (password is hashed) and return a token.
POST /auth/login     Check email + password and return a signed JWT.
GET  /auth/me        The signed-in user (checks that a stored token still works).
POST /auth/forgot-password  Start a password reset (same reply whether or not the email exists).
POST /auth/reset-password   Set a new password with a reset token.
"""

from __future__ import annotations

import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.security import (
    ROLE_IDS,
    create_access_token,
    hash_password,
    primary_role,
    role_names,
    token_expiry_minutes,
    verify_dummy_password,
    verify_password,
)
from db.deps import get_current_user, get_db
from models.password_reset_token import PasswordResetToken
from models.user import User
from models.user_roles import UserRole
from schemas.auth import (
    AuthUser,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
)

router = APIRouter(prefix="/auth", tags=["auth"])

INVALID_CREDENTIALS = "Invalid email or password."
ACCOUNT_TAKEN = "That username or email is already in use."
FORGOT_PASSWORD_MESSAGE = "If an account uses that email, a password reset link has been sent."
INVALID_RESET_TOKEN = "This reset link is invalid or has expired."
RESET_TOKEN_MINUTES = 30


def taken_conflict(
    db: Session, email: str | None, username: str | None, exclude: User | None = None
) -> str | None:
    """The 409 message if `email` or `username` belongs to another account, else None."""
    def others(query):
        if exclude is not None:
            query = query.filter(User.user_id != exclude.user_id)
        return query.first() is not None

    if email and others(db.query(User).filter(func.lower(User.email) == email.lower())):
        return "Email is already registered."
    if username and others(db.query(User).filter(func.lower(User.username) == username.lower())):
        return "Username is already taken."
    return None


def _role_ids(db: Session, user: User) -> list[int]:
    rows = db.query(UserRole.role_id).filter(UserRole.user_id == user.user_id).all()
    return [row[0] for row in rows]


def build_auth_user(db: Session, user: User) -> AuthUser:
    role_ids = _role_ids(db, user)
    return AuthUser(
        user_id=user.user_id,
        username=user.username,
        email=user.email,
        role=primary_role(role_ids),
        roles=role_names(role_ids) or ["player"],
    )


def build_token_response(db: Session, user: User) -> TokenResponse:
    auth_user = build_auth_user(db, user)
    return TokenResponse(
        access_token=create_access_token(user.user_id, auth_user.role),
        expires_in=token_expiry_minutes() * 60,
        user=auth_user,
    )


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an account",
)
def register(data: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    email = data.email.lower()

    conflict = taken_conflict(db, email, data.username)
    if conflict:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=conflict)

    user = User(
        username=data.username,
        email=email,
        password_hash=hash_password(data.password),
        is_active=True,
    )
    # Two identical sign-ups at the same moment both pass the check above;
    # the unique constraint stops the second one, which gets a 409, not a 500.
    try:
        db.add(user)
        db.flush()

        db.add(UserRole(user_id=user.user_id, role_id=ROLE_IDS["player"]))
        if data.is_developer:
            db.add(UserRole(user_id=user.user_id, role_id=ROLE_IDS["developer"]))

        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, detail=ACCOUNT_TAKEN)
    db.refresh(user)
    return build_token_response(db, user)


@router.post("/login", response_model=TokenResponse, summary="Log in")
def login(data: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.query(User).filter(func.lower(User.email) == data.email.lower()).first()

    if user is None:
        verify_dummy_password(data.password)  # same timing as a wrong password
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail=INVALID_CREDENTIALS)

    if not verify_password(data.password, user.password_hash) or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail=INVALID_CREDENTIALS)

    return build_token_response(db, user)


@router.get("/me", response_model=AuthUser, summary="The signed-in user")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> AuthUser:
    return build_auth_user(db, user)


# ---------------------------------------------------------------------------
# Password reset
# ---------------------------------------------------------------------------

def hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _reset_dev_mode() -> bool:
    return os.getenv("PASSWORD_RESET_DEV_MODE", "false").lower() in ("1", "true", "yes")


@router.post(
    "/forgot-password",
    response_model=ForgotPasswordResponse,
    summary="Start a password reset",
)
def forgot_password(
    data: ForgotPasswordRequest, db: Session = Depends(get_db)
) -> ForgotPasswordResponse:
    """Always the same reply, so the form can't be used to find out who has an account.

    No email is sent yet. In dev mode (PASSWORD_RESET_DEV_MODE=true) the link
    comes back in the response so it can be shown on screen.
    """
    response = ForgotPasswordResponse(message=FORGOT_PASSWORD_MESSAGE)
    user = db.query(User).filter(func.lower(User.email) == data.email.lower()).first()
    if user is None or not user.is_active:
        return response

    token = secrets.token_urlsafe(32)
    db.add(PasswordResetToken(
        user_id=user.user_id,
        token_hash=hash_reset_token(token),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=RESET_TOKEN_MINUTES),
    ))
    db.commit()

    if _reset_dev_mode():
        frontend = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")
        response.reset_url = f"{frontend}/reset-password?token={token}"
    return response


@router.post("/reset-password", response_model=MessageResponse, summary="Set a new password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)) -> MessageResponse:
    """Unknown, expired and already-used tokens all get the same 400."""
    row = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == hash_reset_token(data.token))
        .with_for_update()
        .first()
    )
    now = datetime.now(timezone.utc)
    if row is None or row.used_at is not None or row.expires_at <= now:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=INVALID_RESET_TOKEN)

    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=INVALID_RESET_TOKEN)

    user.password_hash = hash_password(data.new_password)
    row.used_at = now
    # Any other open links for this user stop working too.
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.user_id,
        PasswordResetToken.used_at.is_(None),
    ).update({PasswordResetToken.used_at: now}, synchronize_session=False)
    db.commit()
    return MessageResponse(message="Your password has been reset. You can log in now.")
