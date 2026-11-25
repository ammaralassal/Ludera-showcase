"""Stripe wrapper for game donations (CAP-53).

Everything that talks to Stripe goes through this module so tests can
replace these functions with fakes. Stripe is optional: without
``STRIPE_SECRET_KEY`` the app runs as normal and donations are disabled.

Only TEST mode keys are accepted (``sk_test_...``). A live key is ignored so
no real money can move from a misconfigured environment.

Env vars
--------
STRIPE_SECRET_KEY      sk_test_... key. Unset means donations are disabled.
STRIPE_WEBHOOK_SECRET  whsec_... signing secret for POST /donations/webhook.
                       Optional: without it the webhook route returns 503 and
                       donations are confirmed when the player returns from
                       Checkout instead.
STRIPE_CURRENCY        ISO currency code, default "usd".
"""

from __future__ import annotations

import os
from typing import Any

import stripe


def secret_key() -> str | None:
    key = os.getenv("STRIPE_SECRET_KEY", "").strip()
    if not key.startswith("sk_test_"):
        return None
    return key


def is_enabled() -> bool:
    return secret_key() is not None


def webhook_secret() -> str | None:
    return os.getenv("STRIPE_WEBHOOK_SECRET", "").strip() or None


def currency() -> str:
    return os.getenv("STRIPE_CURRENCY", "usd").strip().lower() or "usd"


def _client() -> stripe.StripeClient:
    return stripe.StripeClient(secret_key())


def create_checkout_session(
    *,
    amount_cents: int,
    game_title: str,
    success_url: str,
    cancel_url: str,
    metadata: dict[str, str],
) -> Any:
    """Create a one-off Checkout session. Returns the Stripe session object
    (it has ``id`` and ``url``)."""
    return _client().v1.checkout.sessions.create(
        params={
            "mode": "payment",
            "line_items": [
                {
                    "quantity": 1,
                    "price_data": {
                        "currency": currency(),
                        "unit_amount": amount_cents,
                        "product_data": {"name": f"Donation to {game_title}"},
                    },
                }
            ],
            "success_url": success_url,
            "cancel_url": cancel_url,
            "metadata": metadata,
        }
    )


def retrieve_checkout_session(session_id: str) -> Any:
    return _client().v1.checkout.sessions.retrieve(session_id)


def construct_webhook_event(payload: bytes, signature: str) -> Any:
    """Verify the Stripe-Signature header. Raises ValueError or
    stripe.SignatureVerificationError for a bad payload or signature."""
    return _client().construct_event(payload, signature, webhook_secret())
