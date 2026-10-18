import uuid
from sqlalchemy import Column, Text, String, Integer, ForeignKey
from sqlalchemy.dialects.postgresql import UUID, TIMESTAMP as PGTS
from sqlalchemy.sql import func

from db.base import Base


class GameVideo(Base):
    __tablename__ = "game_videos"

    video_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    game_id = Column(UUID(as_uuid=True), ForeignKey("games.game_id", ondelete="CASCADE"), nullable=False)

    video_url = Column(Text, nullable=False)
    thumbnail_url = Column(Text)

    platform = Column(String(20))
    display_order = Column(Integer, nullable=False, default=0)

    created_at = Column(PGTS(timezone=True), nullable=False, server_default=func.now())