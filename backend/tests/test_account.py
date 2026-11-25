from fastapi.testclient import TestClient
import pytest

from core.security import verify_password
from main import app
from routers import account as account_router
from routers import auth as auth_router


def login(client, email, password):
    return client.post("/auth/login", json={"email": email, "password": password})


# ---------------------------------------------------------------------------
# PATCH /account
# ---------------------------------------------------------------------------

def test_update_account_requires_a_token(client):
    assert client.patch("/account", json={"username": "new_name"}).status_code == 401


def test_change_username_and_email(client, make_user, auth_headers, db):
    user = make_user("alice")

    response = client.patch(
        "/account",
        json={"username": "alice2", "email": "Alice2@Test.dev", "current_password": "password123"},
        headers=auth_headers(user),
    )

    assert response.status_code == 200
    assert response.json()["username"] == "alice2"
    assert response.json()["email"] == "alice2@test.dev"
    db.refresh(user)
    assert user.username == "alice2"


def test_change_username_alone_needs_no_password(client, make_user, auth_headers):
    user = make_user("alice")

    response = client.patch("/account", json={"username": "alice2"}, headers=auth_headers(user))

    assert response.status_code == 200


def test_change_email_needs_the_current_password(client, make_user, auth_headers, db):
    user = make_user("alice")

    missing = client.patch("/account", json={"email": "new@test.dev"}, headers=auth_headers(user))
    wrong = client.patch(
        "/account",
        json={"email": "new@test.dev", "current_password": "not-my-password"},
        headers=auth_headers(user),
    )

    assert missing.status_code == 400
    assert wrong.status_code == 400
    assert wrong.json()["detail"] == "Current password is incorrect."
    db.refresh(user)
    assert user.email == "alice@test.dev"


def test_change_password_needs_the_current_password(client, make_user, auth_headers):
    user = make_user("alice")

    wrong = client.patch(
        "/account",
        json={"current_password": "not-it", "new_password": "brand-new-pass"},
        headers=auth_headers(user),
    )
    missing = client.patch(
        "/account", json={"new_password": "brand-new-pass"}, headers=auth_headers(user)
    )

    assert wrong.status_code == 400
    assert missing.status_code == 400
    assert login(client, "alice@test.dev", "password123").status_code == 200


def test_change_password_then_log_in_with_it(client, make_user, auth_headers):
    user = make_user("alice")

    response = client.patch(
        "/account",
        json={"current_password": "password123", "new_password": "brand-new-pass"},
        headers=auth_headers(user),
    )

    assert response.status_code == 200
    assert login(client, "alice@test.dev", "brand-new-pass").status_code == 200
    assert login(client, "alice@test.dev", "password123").status_code == 401


def test_taken_username_or_email_returns_409(client, make_user, auth_headers):
    user = make_user("alice")
    make_user("bob")

    name = client.patch("/account", json={"username": "BOB"}, headers=auth_headers(user))
    email = client.patch(
        "/account",
        json={"email": "bob@test.dev", "current_password": "password123"},
        headers=auth_headers(user),
    )

    assert name.status_code == 409
    assert name.json()["detail"] == "Username is already taken."
    assert email.status_code == 409
    assert email.json()["detail"] == "Email is already registered."


def test_keeping_your_own_username_is_not_a_conflict(client, make_user, auth_headers):
    user = make_user("alice")

    response = client.patch(
        "/account", json={"username": "alice", "email": "alice@test.dev"}, headers=auth_headers(user)
    )

    assert response.status_code == 200


def test_update_race_on_unique_column_returns_409(client, make_user, auth_headers, monkeypatch):
    # Simulate a second request claiming the name between the check and the commit.
    user = make_user("alice")
    make_user("bob")
    monkeypatch.setattr(account_router, "taken_conflict", lambda *a, **k: None)

    response = client.patch("/account", json={"username": "bob"}, headers=auth_headers(user))

    assert response.status_code == 409


# ---------------------------------------------------------------------------
# Register race
# ---------------------------------------------------------------------------

def test_simultaneous_identical_signups_return_409_not_500(client, monkeypatch):
    body = {"username": "alice", "email": "alice@test.dev", "password": "correct-horse"}
    assert client.post("/auth/register", json=body).status_code == 201

    # The second sign-up passed the pre-check before the first one committed.
    monkeypatch.setattr(auth_router, "taken_conflict", lambda *a, **k: None)
    response = client.post("/auth/register", json=body)

    assert response.status_code == 409


# ---------------------------------------------------------------------------
# Password reset
# ---------------------------------------------------------------------------

def forgot(client, email):
    return client.post("/auth/forgot-password", json={"email": email})


def token_from(response):
    return response.json()["reset_url"].split("token=", 1)[1]


def test_forgot_password_same_reply_for_known_and_unknown_email(client, make_user, monkeypatch):
    monkeypatch.setenv("PASSWORD_RESET_DEV_MODE", "false")
    make_user("alice")

    known = forgot(client, "alice@test.dev")
    unknown = forgot(client, "nobody@test.dev")

    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert known.json()["reset_url"] is None


def test_forgot_password_stores_only_a_hash(client, make_user, monkeypatch, db):
    monkeypatch.setenv("PASSWORD_RESET_DEV_MODE", "true")
    make_user("alice")

    token = token_from(forgot(client, "alice@test.dev"))

    from models.password_reset_token import PasswordResetToken
    row = db.query(PasswordResetToken).one()
    assert row.token_hash != token
    assert row.token_hash == auth_router.hash_reset_token(token)


def test_reset_password_then_log_in_and_token_is_single_use(client, make_user, monkeypatch):
    monkeypatch.setenv("PASSWORD_RESET_DEV_MODE", "true")
    make_user("alice")
    token = token_from(forgot(client, "alice@test.dev"))

    first = client.post("/auth/reset-password", json={"token": token, "new_password": "reset-pass-1"})
    again = client.post("/auth/reset-password", json={"token": token, "new_password": "reset-pass-2"})

    assert first.status_code == 200
    assert again.status_code == 400
    assert login(client, "alice@test.dev", "reset-pass-1").status_code == 200
    assert login(client, "alice@test.dev", "password123").status_code == 401


def test_reset_password_with_unknown_token_returns_400(client):
    response = client.post("/auth/reset-password", json={"token": "nope", "new_password": "reset-pass-1"})

    assert response.status_code == 400


def test_reset_password_with_expired_token_returns_400(client, make_user, monkeypatch, db):
    from datetime import datetime, timedelta, timezone
    from models.password_reset_token import PasswordResetToken

    monkeypatch.setenv("PASSWORD_RESET_DEV_MODE", "true")
    user = make_user("alice")
    token = token_from(forgot(client, "alice@test.dev"))
    row = db.query(PasswordResetToken).one()
    row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()

    response = client.post("/auth/reset-password", json={"token": token, "new_password": "reset-pass-1"})

    assert response.status_code == 400
    db.refresh(user)
    assert verify_password("password123", user.password_hash)


# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------

def test_missing_jwt_secret_stops_startup(monkeypatch):
    monkeypatch.delenv("JWT_SECRET_KEY", raising=False)

    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        with TestClient(app):
            pass
