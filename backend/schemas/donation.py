from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

# $1.00 to $10,000.00. Stripe's own minimum is $0.50.
MIN_DONATION_CENTS = 100
MAX_DONATION_CENTS = 1_000_000
# Up to $10,000,000.00.
MAX_GOAL_CENTS = 1_000_000_000


class FundingGoalUpdate(BaseModel):
    goal_cents: int | None = Field(
        default=None,
        ge=MIN_DONATION_CENTS,
        le=MAX_GOAL_CENTS,
        description="Funding goal in cents. Null removes the goal.",
    )


class FundingSummary(BaseModel):
    game_id: UUID
    goal_cents: int | None
    raised_cents: int
    donations: int
    donors: int
    currency: str
    donations_enabled: bool = Field(
        description="False when the server has no Stripe test key configured."
    )


class DonationCheckoutCreate(BaseModel):
    amount_cents: int = Field(ge=MIN_DONATION_CENTS, le=MAX_DONATION_CENTS)


class DonationCheckoutResponse(BaseModel):
    donation_id: UUID
    checkout_url: str


class DonationConfirm(BaseModel):
    session_id: str = Field(min_length=1, max_length=255)


class DonationConfirmResponse(BaseModel):
    donation_id: UUID
    game_id: UUID
    amount_cents: int
    status: str


class RecentDonation(BaseModel):
    donation_id: UUID
    game_id: UUID
    game_title: str
    donor_username: str | None
    amount_cents: int
    completed_at: datetime | None
