import uuid
from sqlalchemy import Column, String, Text, TIMESTAMP, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base


class DeveloperProfile(Base):
    __tablename__ = "developer_profiles"

    profile_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), unique=True, nullable=False)
    studio_name = Column(String(50), nullable=False)
    bio = Column(Text)
    steam_url = Column(Text)
    itch_url = Column(Text)
    twitter_url = Column(Text)
    avatar_url = Column(Text)
    banner_url = Column(Text)
    created_at = Column(TIMESTAMP, server_default=func.now())
