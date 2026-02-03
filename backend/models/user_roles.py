from sqlalchemy import Column, SmallInteger, TIMESTAMP, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base


class UserRole(Base):
    __tablename__ = "user_roles"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), primary_key=True)
    role_id = Column(SmallInteger, ForeignKey("roles.role_id"), primary_key=True)
    assigned_at = Column(TIMESTAMP, server_default=func.now())
