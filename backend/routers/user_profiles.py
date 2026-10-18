"""
Public-profile customisation (avatar, banner, bio, theme) for every account.

GET  /user-profiles/{username}  public, used by /user/[username]
GET  /me/profile                current user's editable profile
PUT  /me/profile                save current user's profile

Identity comes from the X-User-Id header — the same demo-auth pattern as
X-Admin-Id in routers/admin.py. Swap for a real token dependency once auth
lands; the endpoints never trust a user id from the path or body.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from db.deps import get_db
from models.developer_profile import DeveloperProfile
from models.user import User
from models.user_profile import UserProfile
from schemas.user_profile import UserProfileResponse, UserProfileUpdate

router = APIRouter(tags=["user-profiles"])


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def require_current_user(
    x_user_id: str = Header(
        ...,
        alias="X-User-Id",
        description="UUID of the authenticated user.",
    ),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the authenticated user from the X-User-Id header."""
    try:
        user_uuid = UUID(x_user_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-User-Id header must be a valid UUID.",
        )

    user = db.query(User).filter(User.user_id == user_uuid).first()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unknown or inactive user.",
        )
    return user


def _build_response(user: User, db: Session) -> UserProfileResponse:
    """Merge the saved profile with developer-profile fallbacks.

    Developers who haven't customised yet keep showing their studio name,
    avatar, banner and bio from developer_profiles.
    """
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.user_id).first()
    if profile is not None:
        return UserProfileResponse(
            user_id=user.user_id,
            username=user.username,
            display_name=profile.display_name,
            bio=profile.bio,
            avatar_url=profile.avatar_url,
            banner_url=profile.banner_url,
            theme=profile.theme,
            is_customized=True,
            updated_at=profile.updated_at,
        )

    dev = db.query(DeveloperProfile).filter(DeveloperProfile.user_id == user.user_id).first()
    return UserProfileResponse(
        user_id=user.user_id,
        username=user.username,
        display_name=dev.studio_name if dev else user.username,
        bio=dev.bio if dev else None,
        avatar_url=dev.avatar_url if dev else None,
        banner_url=dev.banner_url if dev else None,
        theme="default",
        is_customized=False,
        updated_at=None,
    )


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@router.get("/user-profiles/{username}", response_model=UserProfileResponse)
def get_public_profile(username: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return _build_response(user, db)


@router.get("/me/profile", response_model=UserProfileResponse)
def get_my_profile(
    current_user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
):
    return _build_response(current_user, db)


@router.put("/me/profile", response_model=UserProfileResponse)
def update_my_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
):
    """Create or replace the current user's profile.

    Validation (blank display name, bio > 500 chars, non-http(s) URLs,
    unknown theme) happens in the schema, so invalid input is rejected
    with 422 before anything is written.
    """
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.user_id).first()
    if profile is None:
        profile = UserProfile(user_id=current_user.user_id)
        db.add(profile)

    for field, value in payload.model_dump().items():
        setattr(profile, field, value)

    db.commit()
    return _build_response(current_user, db)
