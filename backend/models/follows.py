from sqlalchemy import Column, TIMESTAMP, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base

class UserFollowsUser(Base):
    __tablename__ = "user_follows_user"

    follower_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), primary_key=True)
    followed_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), primary_key=True)
    created_at = Column(TIMESTAMP, server_default=func.now())


class UserFollowsGame(Base):
    __tablename__ = "user_follows_game"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), primary_key=True)
    game_id = Column(UUID(as_uuid=True), ForeignKey("games.game_id"), primary_key=True)
    created_at = Column(TIMESTAMP, server_default=func.now())
