from sqlalchemy import Column, String, Text, TIMESTAMP, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base


class UserProfile(Base):
    """Public-profile cosmetics for any account (player or developer).

    Kept separate from developer_profiles so players can customise their
    profile without being forced into developer-only fields (studio_name,
    store links). One row per user; created lazily on first save.
    """

    __tablename__ = "user_profiles"

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        primary_key=True,
    )
    display_name = Column(String(50), nullable=False)
    bio = Column(Text)
    avatar_url = Column(Text)
    banner_url = Column(Text)
    theme = Column(String(20), nullable=False, server_default="default")
    created_at = Column(TIMESTAMP, server_default=func.now())
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())
