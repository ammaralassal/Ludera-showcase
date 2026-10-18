from sqlalchemy import Column, ForeignKey, TIMESTAMP
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base


class UsersGameList(Base):
    """One row means this player saved this game. The pair is the key."""

    __tablename__ = "users_game_list"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), primary_key=True)
    game_id = Column(UUID(as_uuid=True), ForeignKey("games.game_id"), primary_key=True)
    saved_at = Column(TIMESTAMP, server_default=func.now(), nullable=False)
