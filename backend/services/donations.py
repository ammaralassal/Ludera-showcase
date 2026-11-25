"""Donation bookkeeping (CAP-53). Stripe calls live in services/payments.py.

Only ``completed`` donations count toward a game's amount raised.
"""

from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from models.donation import DONATION_STATUS_COMPLETED, DONATION_STATUS_PENDING, Donation
from models.game import Game
from models.user import User


@dataclass
class GameTotals:
    raised_cents: int = 0
    donations: int = 0
    donors: int = 0


def game_totals(db: Session, game_id: UUID) -> GameTotals:
    raised, count, donors = (
        db.query(
            func.coalesce(func.sum(Donation.amount_cents), 0),
            func.count(Donation.donation_id),
            func.count(func.distinct(Donation.donor_id)),
        )
        .filter(Donation.game_id == game_id, Donation.status == DONATION_STATUS_COMPLETED)
        .one()
    )
    return GameTotals(raised_cents=int(raised), donations=int(count), donors=int(donors))


def totals_by_game(db: Session, developer_id: UUID) -> dict[UUID, GameTotals]:
    rows = (
        db.query(
            Donation.game_id,
            func.coalesce(func.sum(Donation.amount_cents), 0),
            func.count(Donation.donation_id),
            func.count(func.distinct(Donation.donor_id)),
        )
        .join(Game, Game.game_id == Donation.game_id)
        .filter(Game.developer_id == developer_id, Donation.status == DONATION_STATUS_COMPLETED)
        .group_by(Donation.game_id)
        .all()
    )
    return {
        game_id: GameTotals(raised_cents=int(raised), donations=int(count), donors=int(donors))
        for game_id, raised, count, donors in rows
    }


def studio_donor_count(db: Session, developer_id: UUID) -> int:
    return int(
        db.query(func.count(func.distinct(Donation.donor_id)))
        .join(Game, Game.game_id == Donation.game_id)
        .filter(Game.developer_id == developer_id, Donation.status == DONATION_STATUS_COMPLETED)
        .scalar()
        or 0
    )


def recent_donations(db: Session, developer_id: UUID, limit: int = 10):
    """(Donation, game title, donor username or None), newest first."""
    return (
        db.query(Donation, Game.title, User.username)
        .join(Game, Game.game_id == Donation.game_id)
        .outerjoin(User, User.user_id == Donation.donor_id)
        .filter(Game.developer_id == developer_id, Donation.status == DONATION_STATUS_COMPLETED)
        .order_by(Donation.completed_at.desc().nullslast(), Donation.created_at.desc())
        .limit(limit)
        .all()
    )


def complete_donation(db: Session, stripe_session_id: str, amount_total: int | None) -> Donation | None:
    """Mark the donation for this Checkout session as completed.

    Idempotent: the webhook and the return-from-Checkout confirmation can both
    arrive, and only the first one changes the row. Stripe's ``amount_total``
    is the amount actually charged, so it wins over the amount we asked for.
    Returns the donation, or None when no row matches the session.
    """
    donation = (
        db.query(Donation)
        .filter(Donation.stripe_session_id == stripe_session_id)
        .with_for_update()
        .first()
    )
    if donation is None:
        return None
    if donation.status == DONATION_STATUS_PENDING:
        donation.status = DONATION_STATUS_COMPLETED
        donation.completed_at = func.now()
        if amount_total is not None and amount_total > 0:
            donation.amount_cents = int(amount_total)
    db.commit()
    db.refresh(donation)
    return donation
