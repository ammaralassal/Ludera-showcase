import uuid
from sqlalchemy import Column, ForeignKey
from sqlalchemy.dialects.postgresql import UUID

from db.base import Base


class UsersGameList(Base):
    __tablename__ = "users_game_list"

    game_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    developer_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), nullable=False)
