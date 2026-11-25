import uuid

from sqlalchemy import Column, ForeignKey, Index, Integer, String, TIMESTAMP
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base

DONATION_STATUS_PENDING = "pending"
DONATION_STATUS_COMPLETED = "completed"


class Donation(Base):
    """One donation toward a game's funding goal (CAP-53).

    A row is created as ``pending`` when the player starts a Stripe Checkout
    session. It becomes ``completed`` when Stripe confirms the payment, either
    through the webhook or when the player returns to the game page. Only
    completed rows count toward the amount raised.
    """

    __tablename__ = "donations"
    __table_args__ = (
        Index("ix_donations_game_status", "game_id", "status"),
    )

    donation_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    game_id = Column(
        UUID(as_uuid=True),
        ForeignKey("games.game_id", ondelete="CASCADE"),
        nullable=False,
    )
    donor_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="SET NULL"),
        nullable=True,
    )
    amount_cents = Column(Integer, nullable=False)
    currency = Column(String(3), nullable=False, server_default="usd")
    stripe_session_id = Column(String(255), nullable=False, unique=True)
    status = Column(String(20), nullable=False, server_default=DONATION_STATUS_PENDING)
    created_at = Column(TIMESTAMP, server_default=func.now(), nullable=False)
    completed_at = Column(TIMESTAMP, nullable=True)
