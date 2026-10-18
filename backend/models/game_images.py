import uuid
from sqlalchemy import Column, Text, Integer, Boolean, ForeignKey
from sqlalchemy.dialects.postgresql import UUID, TIMESTAMP as PGTS
from sqlalchemy.sql import func

from db.base import Base


class GameImage(Base):
    __tablename__ = "game_images"

    image_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    game_id = Column(UUID(as_uuid=True), ForeignKey("games.game_id", ondelete="CASCADE"), nullable=False)

    image_url = Column(Text, nullable=False)
    alt_text = Column(Text)

    display_order = Column(Integer, nullable=False, default=0)
    is_cover = Column(Boolean, nullable=False, default=False)

    created_at = Column(PGTS(timezone=True), nullable=False, server_default=func.now())