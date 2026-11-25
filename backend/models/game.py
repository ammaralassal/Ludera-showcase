import uuid
from sqlalchemy import Column, Integer, String, Text, TIMESTAMP, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base

class Game(Base):
    __tablename__ = "games"

    game_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    developer_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), nullable=False)
    title = Column(String(100), nullable=False)
    description = Column(Text)
    platform = Column(String(30), nullable=False)
    # One of schemas.game.Genre. Nullable only for games created before
    # genres existed; new games must pick one.
    genre = Column(String(20), nullable=True)
    demo_url = Column(Text)
    status = Column(String(20), nullable=False)
    approval_status = Column(String(20), nullable=False, server_default="pending_approval")
    rejection_reason = Column(Text, nullable=True)
    cover_image_url = Column(Text, nullable=True)
    # Crowdfunding target in cents (CAP-53). Null means no goal is set.
    funding_goal_cents = Column(Integer, nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())
