"""
/account -- the signed-in user's own login details.

PATCH /account  Change username, email and/or password (a new email or password needs the current one).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.security import hash_password, verify_password
from db.deps import get_current_user, get_db
from models.user import User
from routers.auth import ACCOUNT_TAKEN, build_auth_user, taken_conflict
from schemas.auth import AccountUpdateRequest, AuthUser

router = APIRouter(prefix="/account", tags=["account"])


@router.patch("", response_model=AuthUser, summary="Update your account")
def update_account(
    data: AccountUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AuthUser:
    email = data.email.lower() if data.email else None

    # A new email would let whoever holds the session take over the account
    # through "Forgot password?", so it needs the current password too.
    email_changes = email is not None and email != user.email.lower()
    if data.new_password is not None or email_changes:
        if not data.current_password or not verify_password(data.current_password, user.password_hash):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")

    conflict = taken_conflict(db, email, data.username, exclude=user)
    if conflict:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=conflict)

    if data.username is not None:
        user.username = data.username
    if email is not None:
        user.email = email
    if data.new_password is not None:
        user.password_hash = hash_password(data.new_password)

    # Another request can claim the same name between the check and the commit.
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, detail=ACCOUNT_TAKEN)
    db.refresh(user)
    return build_auth_user(db, user)
