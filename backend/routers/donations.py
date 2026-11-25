"""Donations toward a game's funding goal (CAP-53). Stripe TEST mode only.

GET  /games/{game_id}/funding             Goal, amount raised and donor count. Public.
PUT  /games/{game_id}/funding-goal        Set or clear the goal. Owning developer only.
POST /games/{game_id}/donations/checkout  Start a Stripe Checkout session. Signed in.
POST /donations/confirm                   Confirm a finished Checkout session. Signed in.
POST /donations/webhook                   Stripe webhook (checkout.session.completed).

The donor is always the caller from the Bearer token. A donation only counts
once Stripe reports the session as paid, through the webhook or through
/donations/confirm when the player returns to the game page.
"""

from __future__ import annotations

import json
import logging
import os
import re
from uuid import UUID

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from db.deps import get_current_user, get_db, get_optional_user, require_role
from models.donation import Donation
from models.game import Game
from models.user import User
from schemas.donation import (
    DonationCheckoutCreate,
    DonationCheckoutResponse,
    DonationConfirm,
    DonationConfirmResponse,
    FundingGoalUpdate,
    FundingSummary,
)
from services import payments
from services.donations import complete_donation, game_totals

logger = logging.getLogger(__name__)

router = APIRouter(tags=["donations"])

# Same rule as the CORS setup in main.py: loopback on any port, plus CORS_ORIGINS.
_LOOPBACK = re.compile(r"^http://(localhost|127\.0\.0\.1)(:\d+)?$")
_PAID_EVENTS = {"checkout.session.completed", "checkout.session.async_payment_succeeded"}


def _not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found.")


def _visible_game(db: Session, game_id: UUID, viewer: User | None) -> Game:
    """Approved games are public; others only for their developer (404 otherwise)."""
    game = db.get(Game, game_id)
    if game is None:
        raise _not_found()
    if game.approval_status != "approved" and (
        viewer is None or viewer.user_id != game.developer_id
    ):
        raise _not_found()
    return game


def _summary(db: Session, game: Game) -> FundingSummary:
    totals = game_totals(db, game.game_id)
    return FundingSummary(
        game_id=game.game_id,
        goal_cents=game.funding_goal_cents,
        raised_cents=totals.raised_cents,
        donations=totals.donations,
        donors=totals.donors,
        currency=payments.currency(),
        donations_enabled=payments.is_enabled(),
    )


def _frontend_origin(request: Request) -> str:
    """Where Stripe sends the player back. The request's Origin when it is a
    frontend we already trust for CORS, else FRONTEND_URL, else localhost."""
    origin = (request.headers.get("origin") or "").rstrip("/")
    allowed = {
        o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()
    }
    if origin and (origin in allowed or _LOOPBACK.match(origin)):
        return origin
    return (os.getenv("FRONTEND_URL", "").strip() or "http://localhost:3000").rstrip("/")


def _require_payments() -> None:
    if not payments.is_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Donations are not available right now.",
        )


@router.get(
    "/games/{game_id}/funding",
    response_model=FundingSummary,
    summary="A game's funding goal and progress",
)
def get_funding(
    game_id: UUID,
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> FundingSummary:
    return _summary(db, _visible_game(db, game_id, viewer))


@router.put(
    "/games/{game_id}/funding-goal",
    response_model=FundingSummary,
    summary="Set or clear a game's funding goal (owning developer)",
)
def set_funding_goal(
    game_id: UUID,
    body: FundingGoalUpdate,
    developer: User = Depends(require_role("developer")),
    db: Session = Depends(get_db),
) -> FundingSummary:
    game = db.get(Game, game_id)
    # 404 rather than 403 for other studios' games, like the rest of /games.
    if game is None or game.developer_id != developer.user_id:
        raise _not_found()
    game.funding_goal_cents = body.goal_cents
    db.commit()
    db.refresh(game)
    return _summary(db, game)


@router.post(
    "/games/{game_id}/donations/checkout",
    response_model=DonationCheckoutResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Start a Stripe Checkout session for a donation",
)
def create_donation_checkout(
    game_id: UUID,
    body: DonationCheckoutCreate,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DonationCheckoutResponse:
    _require_payments()
    game = db.get(Game, game_id)
    if game is None or game.approval_status != "approved":
        raise _not_found()
    if game.funding_goal_cents is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This game has no funding goal.",
        )
    if game.developer_id == user.user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot donate to your own game.",
        )

    base = f"{_frontend_origin(request)}/game/{game.game_id}"
    try:
        session = payments.create_checkout_session(
            amount_cents=body.amount_cents,
            game_title=game.title,
            # Stripe fills in {CHECKOUT_SESSION_ID} itself.
            success_url=f"{base}?donation=success&session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{base}?donation=cancelled",
            metadata={"game_id": str(game.game_id), "donor_id": str(user.user_id)},
        )
    except stripe.StripeError:
        logger.exception("Stripe checkout session failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not start the payment. Please try again.",
        )

    donation = Donation(
        game_id=game.game_id,
        donor_id=user.user_id,
        amount_cents=body.amount_cents,
        currency=payments.currency(),
        stripe_session_id=session.id,
    )
    db.add(donation)
    db.commit()
    db.refresh(donation)
    return DonationCheckoutResponse(donation_id=donation.donation_id, checkout_url=session.url)


@router.post(
    "/donations/confirm",
    response_model=DonationConfirmResponse,
    summary="Confirm a donation after the player returns from Stripe Checkout",
)
def confirm_donation(
    body: DonationConfirm,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DonationConfirmResponse:
    _require_payments()
    donation = (
        db.query(Donation)
        .filter(
            Donation.stripe_session_id == body.session_id,
            Donation.donor_id == user.user_id,
        )
        .first()
    )
    if donation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Donation not found.")

    try:
        session = payments.retrieve_checkout_session(body.session_id)
    except stripe.StripeError:
        logger.exception("Stripe session lookup failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not check the payment. Please refresh the page.",
        )

    if session.payment_status == "paid":
        donation = complete_donation(db, body.session_id, session.amount_total) or donation

    return DonationConfirmResponse(
        donation_id=donation.donation_id,
        game_id=donation.game_id,
        amount_cents=donation.amount_cents,
        status=donation.status,
    )


@router.post("/donations/webhook", summary="Stripe webhook", include_in_schema=False)
async def stripe_webhook(request: Request, db: Session = Depends(get_db)) -> dict:
    if not payments.is_enabled() or payments.webhook_secret() is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Webhook is not configured.",
        )
    payload = await request.body()
    signature = request.headers.get("stripe-signature", "")
    try:
        payments.construct_webhook_event(payload, signature)
        # Verified; read the plain JSON so we do not depend on SDK object shapes.
        event = json.loads(payload)
    except (ValueError, stripe.SignatureVerificationError):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid signature.")

    if event.get("type") in _PAID_EVENTS:
        session = event["data"]["object"]
        if session.get("payment_status") == "paid":
            complete_donation(db, session["id"], session.get("amount_total"))
    return {"received": True}
