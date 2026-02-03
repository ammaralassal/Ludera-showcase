from sqlalchemy import Column, SmallInteger, String

from db.base import Base

class Role(Base):
    __tablename__ = "roles"

    role_id = Column(SmallInteger, primary_key=True)
    role_name = Column(String(30), unique=True, nullable=False)
    description = Column(String(255))
