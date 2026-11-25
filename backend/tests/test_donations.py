"""Donations toward a game's funding goal (CAP-53).

Stripe is never called: every test replaces the functions in
services/payments.py with fakes, and uses a made-up sk_test_ key.
"""

import json
from types import SimpleNamespace

import pytest
import stripe

from models.donation import Donation
from services import payments

FAKE_KEY = "sk_test_fake_key_for_tests"
FAKE_WEBHOOK_SECRET = "whsec_fake_secret_for_tests"


@pytest.fixture
def stripe_on(monkeypatch):
    """Turn donations on and record every fake Stripe call."""
    monkeypatch.setenv("STRIPE_SECRET_KEY", FAKE_KEY)
    calls = {"create": [], "sessions": {}}

    def fake_create(**kwargs):
        session_id = f"cs_test_{len(calls['create']) + 1}"
        calls["create"].append(kwargs)
        calls["sessions"][session_id] = SimpleNamespace(
            id=session_id,
            payment_status="unpaid",
            amount_total=kwargs["amount_cents"],
        )
        return SimpleNamespace(id=session_id, url=f"https://checkout.stripe.test/{session_id}")

    def fake_retrieve(session_id):
        return calls["sessions"][session_id]

    monkeypatch.setattr(payments, "create_checkout_session", fake_create)
    monkeypatch.setattr(payments, "retrieve_checkout_session", fake_retrieve)
    return calls


@pytest.fixture(autouse=True)
def no_stripe_env(monkeypatch):
    """Ignore whatever Stripe settings a developer's backend/.env holds."""
    monkeypatch.delenv("STRIPE_SECRET_KEY", raising=False)
    monkeypatch.delenv("STRIPE_WEBHOOK_SECRET", raising=False)
    monkeypatch.delenv("STRIPE_CURRENCY", raising=False)
    # Blank, as in a fresh copy of .env.example: must fall back to localhost:3000.
    monkeypatch.setenv("FRONTEND_URL", "")


def _funded_game(make_user, make_game, db, goal=50_000):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    game.funding_goal_cents = goal
    db.commit()
    return dev, game


def _checkout(client, game, headers, amount=2_500, origin=None):
    if origin:
        headers = {**headers, "Origin": origin}
    return client.post(
        f"/games/{game.game_id}/donations/checkout",
        json={"amount_cents": amount},
        headers=headers,
    )


def _pay(stripe_on, session_id, amount=None):
    session = stripe_on["sessions"][session_id]
    session.payment_status = "paid"
    if amount is not None:
        session.amount_total = amount


# ─── Funding goal ────────────────────────────────────────────────────────────


def test_developer_sets_edits_and_clears_goal(client, make_user, make_game, auth_headers):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)

    set_resp = client.put(
        f"/games/{game.game_id}/funding-goal",
        json={"goal_cents": 100_000},
        headers=auth_headers(dev),
    )
    edit_resp = client.put(
        f"/games/{game.game_id}/funding-goal",
        json={"goal_cents": 250_000},
        headers=auth_headers(dev),
    )

    assert set_resp.status_code == 200
    assert set_resp.json()["goal_cents"] == 100_000
    assert edit_resp.json()["goal_cents"] == 250_000
    assert client.get(f"/games/{game.game_id}").json()["funding_goal_cents"] == 250_000

    cleared = client.put(
        f"/games/{game.game_id}/funding-goal", json={"goal_cents": None}, headers=auth_headers(dev)
    )
    assert cleared.json()["goal_cents"] is None


def test_only_the_owner_can_set_the_goal(client, make_user, make_game, auth_headers):
    dev = make_user("aurora", developer=True)
    other_dev = make_user("pixel", developer=True)
    player = make_user("player")
    game = make_game(dev)
    url = f"/games/{game.game_id}/funding-goal"

    assert client.put(url, json={"goal_cents": 1000}).status_code == 401
    assert client.put(url, json={"goal_cents": 1000}, headers=auth_headers(player)).status_code == 403
    assert (
        client.put(url, json={"goal_cents": 1000}, headers=auth_headers(other_dev)).status_code
        == 404
    )


@pytest.mark.parametrize("goal", [0, 50, -100, 2_000_000_000])
def test_goal_must_be_in_range(client, make_user, make_game, auth_headers, goal):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    resp = client.put(
        f"/games/{game.game_id}/funding-goal", json={"goal_cents": goal}, headers=auth_headers(dev)
    )
    assert resp.status_code == 422


def test_funding_summary_without_stripe(client, db, make_user, make_game):
    _, game = _funded_game(make_user, make_game, db)

    resp = client.get(f"/games/{game.game_id}/funding")

    assert resp.status_code == 200
    assert resp.json() == {
        "game_id": str(game.game_id),
        "goal_cents": 50_000,
        "raised_cents": 0,
        "donations": 0,
        "donors": 0,
        "currency": "usd",
        "donations_enabled": False,
    }


def test_funding_hidden_for_unapproved_game(client, make_user, make_game, auth_headers):
    dev = make_user("aurora", developer=True)
    game = make_game(dev, approval_status="pending_approval")

    assert client.get(f"/games/{game.game_id}/funding").status_code == 404
    owner = client.get(f"/games/{game.game_id}/funding", headers=auth_headers(dev))
    assert owner.status_code == 200


def test_live_key_is_ignored(client, db, make_user, make_game, monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_live_should_never_be_used")
    _, game = _funded_game(make_user, make_game, db)

    assert client.get(f"/games/{game.game_id}/funding").json()["donations_enabled"] is False


# ─── Checkout ────────────────────────────────────────────────────────────────


def test_checkout_disabled_without_stripe_key(client, db, make_user, make_game, auth_headers):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")

    resp = _checkout(client, game, auth_headers(player))

    assert resp.status_code == 503
    assert db.query(Donation).count() == 0


def test_checkout_requires_sign_in(client, db, make_user, make_game, stripe_on):
    _, game = _funded_game(make_user, make_game, db)
    assert _checkout(client, game, {}).status_code == 401
    assert stripe_on["create"] == []


def test_checkout_creates_pending_donation(client, db, make_user, make_game, auth_headers, stripe_on):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")

    resp = _checkout(client, game, auth_headers(player), origin="http://localhost:3020")

    assert resp.status_code == 201
    assert resp.json()["checkout_url"] == "https://checkout.stripe.test/cs_test_1"
    call = stripe_on["create"][0]
    assert call["amount_cents"] == 2_500
    assert call["success_url"] == (
        f"http://localhost:3020/game/{game.game_id}"
        "?donation=success&session_id={CHECKOUT_SESSION_ID}"
    )
    assert call["metadata"] == {"game_id": str(game.game_id), "donor_id": str(player.user_id)}
    donation = db.query(Donation).one()
    assert donation.status == "pending"
    assert donation.donor_id == player.user_id
    # Pending donations do not count yet.
    assert client.get(f"/games/{game.game_id}/funding").json()["raised_cents"] == 0


def test_checkout_ignores_untrusted_origin(client, db, make_user, make_game, auth_headers, stripe_on):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")

    _checkout(client, game, auth_headers(player), origin="https://evil.example")

    assert stripe_on["create"][0]["cancel_url"].startswith("http://localhost:3000/game/")


def test_checkout_rules(client, db, make_user, make_game, auth_headers, stripe_on):
    dev, game = _funded_game(make_user, make_game, db)
    no_goal = make_game(dev, title="No Goal")
    pending = make_game(dev, title="Pending", approval_status="pending_approval")
    player = make_user("player")
    headers = auth_headers(player)

    assert _checkout(client, game, auth_headers(dev)).status_code == 400  # own game
    assert _checkout(client, no_goal, headers).status_code == 400
    assert _checkout(client, pending, headers).status_code == 404
    assert _checkout(client, game, headers, amount=50).status_code == 422
    assert _checkout(client, game, headers, amount=2_000_000).status_code == 422
    assert stripe_on["create"] == []


def test_stripe_error_returns_502(client, db, make_user, make_game, auth_headers, stripe_on, monkeypatch):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")

    def boom(**kwargs):
        raise stripe.APIConnectionError("network down")

    monkeypatch.setattr(payments, "create_checkout_session", boom)

    assert _checkout(client, game, auth_headers(player)).status_code == 502
    assert db.query(Donation).count() == 0


# ─── Confirmation ────────────────────────────────────────────────────────────


def test_confirm_paid_session_updates_progress(
    client, db, make_user, make_game, auth_headers, stripe_on
):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")
    headers = auth_headers(player)
    _checkout(client, game, headers, amount=2_500)
    _pay(stripe_on, "cs_test_1")

    resp = client.post("/donations/confirm", json={"session_id": "cs_test_1"}, headers=headers)
    again = client.post("/donations/confirm", json={"session_id": "cs_test_1"}, headers=headers)

    assert resp.status_code == 200
    assert resp.json()["status"] == "completed"
    assert again.json()["status"] == "completed"
    funding = client.get(f"/games/{game.game_id}/funding").json()
    assert funding["raised_cents"] == 2_500
    assert funding["donations"] == 1
    assert funding["donors"] == 1


def test_confirm_unpaid_session_stays_pending(
    client, db, make_user, make_game, auth_headers, stripe_on
):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")
    headers = auth_headers(player)
    _checkout(client, game, headers)

    resp = client.post("/donations/confirm", json={"session_id": "cs_test_1"}, headers=headers)

    assert resp.json()["status"] == "pending"
    assert client.get(f"/games/{game.game_id}/funding").json()["raised_cents"] == 0


def test_confirm_only_by_the_donor(client, db, make_user, make_game, auth_headers, stripe_on):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")
    other = make_user("other")
    _checkout(client, game, auth_headers(player))
    _pay(stripe_on, "cs_test_1")

    resp = client.post(
        "/donations/confirm", json={"session_id": "cs_test_1"}, headers=auth_headers(other)
    )

    assert resp.status_code == 404
    assert db.query(Donation).one().status == "pending"


def test_stripe_amount_wins(client, db, make_user, make_game, auth_headers, stripe_on):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")
    headers = auth_headers(player)
    _checkout(client, game, headers, amount=2_500)
    _pay(stripe_on, "cs_test_1", amount=3_000)

    client.post("/donations/confirm", json={"session_id": "cs_test_1"}, headers=headers)

    assert client.get(f"/games/{game.game_id}/funding").json()["raised_cents"] == 3_000


# ─── Webhook ─────────────────────────────────────────────────────────────────


def _event(session_id, payment_status="paid", amount=2_500, type_="checkout.session.completed"):
    return json.dumps(
        {
            "type": type_,
            "data": {
                "object": {
                    "id": session_id,
                    "payment_status": payment_status,
                    "amount_total": amount,
                }
            },
        }
    ).encode()


@pytest.fixture
def webhook_on(monkeypatch, stripe_on):
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", FAKE_WEBHOOK_SECRET)

    def fake_verify(payload, signature):
        if signature != "good-signature":
            raise stripe.SignatureVerificationError("bad", signature)
        return json.loads(payload)

    monkeypatch.setattr(payments, "construct_webhook_event", fake_verify)
    return stripe_on


def test_webhook_completes_donation(client, db, make_user, make_game, auth_headers, webhook_on):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")
    _checkout(client, game, auth_headers(player))

    resp = client.post(
        "/donations/webhook",
        content=_event("cs_test_1"),
        headers={"Stripe-Signature": "good-signature"},
    )

    assert resp.status_code == 200
    assert client.get(f"/games/{game.game_id}/funding").json()["raised_cents"] == 2_500


def test_webhook_rejects_bad_signature(client, db, make_user, make_game, auth_headers, webhook_on):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")
    _checkout(client, game, auth_headers(player))

    resp = client.post(
        "/donations/webhook",
        content=_event("cs_test_1"),
        headers={"Stripe-Signature": "forged"},
    )

    assert resp.status_code == 400
    assert db.query(Donation).one().status == "pending"


def test_webhook_ignores_unpaid_and_other_events(
    client, db, make_user, make_game, auth_headers, webhook_on
):
    _, game = _funded_game(make_user, make_game, db)
    player = make_user("player")
    _checkout(client, game, auth_headers(player))
    sig = {"Stripe-Signature": "good-signature"}

    client.post("/donations/webhook", content=_event("cs_test_1", "unpaid"), headers=sig)
    client.post(
        "/donations/webhook",
        content=_event("cs_test_1", type_="checkout.session.expired"),
        headers=sig,
    )

    assert db.query(Donation).one().status == "pending"


def test_webhook_unconfigured_returns_503(client, stripe_on):
    resp = client.post("/donations/webhook", content=b"{}", headers={"Stripe-Signature": "x"})
    assert resp.status_code == 503


# ─── Analytics ───────────────────────────────────────────────────────────────


def test_donations_show_in_studio_analytics(
    client, db, make_user, make_game, auth_headers, stripe_on
):
    dev, game = _funded_game(make_user, make_game, db)
    other_game = make_game(dev, title="Second Game")
    player_a = make_user("alice")
    player_b = make_user("bob")
    _checkout(client, game, auth_headers(player_a), amount=1_000)
    _checkout(client, game, auth_headers(player_b), amount=4_000)
    _checkout(client, game, auth_headers(player_a), amount=9_900)  # never paid
    for sid, player in (("cs_test_1", player_a), ("cs_test_2", player_b)):
        _pay(stripe_on, sid)
        client.post("/donations/confirm", json={"session_id": sid}, headers=auth_headers(player))

    report = client.get("/developer/analytics", headers=auth_headers(dev)).json()

    assert report["totals"]["raised_cents"] == 5_000
    assert report["totals"]["donations"] == 2
    assert report["totals"]["donors"] == 2
    by_id = {g["game_id"]: g for g in report["games"]}
    assert by_id[str(game.game_id)]["funding_goal_cents"] == 50_000
    assert by_id[str(game.game_id)]["raised_cents"] == 5_000
    assert by_id[str(other_game.game_id)]["raised_cents"] == 0
    assert {d["donor_username"] for d in report["recent_donations"]} == {"alice", "bob"}
    assert all(d["game_title"] == "Test Game" for d in report["recent_donations"])


def test_other_studios_donations_are_not_in_report(
    client, db, make_user, make_game, auth_headers, stripe_on
):
    _, game = _funded_game(make_user, make_game, db)
    other_dev = make_user("pixel", developer=True)
    player = make_user("player")
    _checkout(client, game, auth_headers(player))
    _pay(stripe_on, "cs_test_1")
    client.post("/donations/confirm", json={"session_id": "cs_test_1"}, headers=auth_headers(player))

    report = client.get("/developer/analytics", headers=auth_headers(other_dev)).json()

    assert report["totals"]["raised_cents"] == 0
    assert report["recent_donations"] == []
