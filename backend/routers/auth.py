"""
/auth -- sign-up and login.

POST /auth/register  Create an account (password is hashed) and return a token.
POST /auth/login     Check email + password and return a signed JWT.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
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
from db.deps import get_db
from models.user import User
from models.user_roles import UserRole
from schemas.auth import AuthUser, LoginRequest, RegisterRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])

INVALID_CREDENTIALS = "Invalid email or password."


def _role_ids(db: Session, user: User) -> list[int]:
    rows = db.query(UserRole.role_id).filter(UserRole.user_id == user.user_id).all()
    return [row[0] for row in rows]


def build_token_response(db: Session, user: User) -> TokenResponse:
    role_ids = _role_ids(db, user)
    role = primary_role(role_ids)
    return TokenResponse(
        access_token=create_access_token(user.user_id, role),
        expires_in=token_expiry_minutes() * 60,
        user=AuthUser(
            user_id=user.user_id,
            username=user.username,
            email=user.email,
            role=role,
            roles=role_names(role_ids) or ["player"],
        ),
    )


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an account",
)
def register(data: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    email = data.email.lower()

    if db.query(User).filter(func.lower(User.email) == email).first():
        raise HTTPException(status.HTTP_409_CONFLICT, detail="Email is already registered.")
    if db.query(User).filter(func.lower(User.username) == data.username.lower()).first():
        raise HTTPException(status.HTTP_409_CONFLICT, detail="Username is already taken.")

    user = User(
        username=data.username,
        email=email,
        password_hash=hash_password(data.password),
        is_active=True,
    )
    db.add(user)
    db.flush()

    db.add(UserRole(user_id=user.user_id, role_id=ROLE_IDS["player"]))
    if data.is_developer:
        db.add(UserRole(user_id=user.user_id, role_id=ROLE_IDS["developer"]))

    db.commit()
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
