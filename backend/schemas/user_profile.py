from datetime import datetime
from typing import Literal, Optional
from urllib.parse import urlparse
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

# Keep in sync with frontend/lib/profileThemes.ts
ProfileTheme = Literal["default", "dark_accent", "studio"]

BIO_MAX_LENGTH = 500
URL_MAX_LENGTH = 2048


def _clean_image_url(value: Optional[str]) -> Optional[str]:
    """Blank -> None (clears the image); otherwise require an absolute http(s) URL."""
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    if len(value) > URL_MAX_LENGTH:
        raise ValueError(f"URL must be at most {URL_MAX_LENGTH} characters")
    parsed = urlparse(value)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Must be a valid http(s) URL")
    return value


class UserProfileUpdate(BaseModel):
    """Full replacement of the editable profile fields (PUT semantics)."""

    display_name: str = Field(..., max_length=50)
    bio: Optional[str] = Field(None, max_length=BIO_MAX_LENGTH)
    avatar_url: Optional[str] = None
    banner_url: Optional[str] = None
    theme: ProfileTheme = "default"

    @field_validator("display_name")
    @classmethod
    def display_name_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Display name is required")
        return value

    @field_validator("bio")
    @classmethod
    def normalise_bio(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @field_validator("avatar_url", "banner_url")
    @classmethod
    def validate_image_url(cls, value: Optional[str]) -> Optional[str]:
        return _clean_image_url(value)


class UserProfileResponse(BaseModel):
    """Public profile. Always returned for an existing user; fields fall back
    to developer-profile values (or defaults) when the user hasn't saved yet."""

    user_id: UUID
    username: str
    display_name: str
    bio: Optional[str]
    avatar_url: Optional[str]
    banner_url: Optional[str]
    theme: ProfileTheme
    is_customized: bool
    updated_at: Optional[datetime]
