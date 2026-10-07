import jwt
from sqlalchemy import select

from core.security import JWT_ALGORITHM, is_password_hash
from models.user import User
from models.user_roles import UserRole

SECRET = "test-only-jwt-secret-key-not-for-real-use"


def register(client, **overrides):
    body = {
        "username": "alice",
        "email": "alice@test.dev",
        "password": "correct-horse",
        **overrides,
    }
    return client.post("/auth/register", json=body)


# ---------------------------------------------------------------------------
# Register
# ---------------------------------------------------------------------------

def test_register_creates_user_and_stores_only_a_hash(client, db):
    response = register(client)

    assert response.status_code == 201
    assert response.json()["user"]["username"] == "alice"

    stored = db.execute(select(User).where(User.username == "alice")).scalar_one()
    assert stored.password_hash != "correct-horse"
    assert is_password_hash(stored.password_hash)


def test_register_gives_player_role_and_developer_role_when_asked(client, db):
    response = register(client, is_developer=True)

    assert response.status_code == 201
    assert response.json()["user"]["role"] == "developer"
    user_id = response.json()["user"]["user_id"]
    role_ids = {r.role_id for r in db.query(UserRole).filter(UserRole.user_id == user_id)}
    assert role_ids == {1, 2}


def test_register_with_existing_email_returns_409(client):
    register(client)

    response = register(client, username="someone_else")

    assert response.status_code == 409


def test_register_with_existing_username_returns_409(client):
    register(client)

    response = register(client, email="other@test.dev")

    assert response.status_code == 409


def test_register_rejects_short_password(client):
    response = register(client, password="short")

    assert response.status_code == 422


# ---------------------------------------------------------------------------
# Login
# ---------------------------------------------------------------------------

def test_login_returns_jwt_with_sub_role_and_exp(client, make_user):
    user = make_user("bob", developer=True, password="bob-password")

    response = client.post("/auth/login", json={"email": "bob@test.dev", "password": "bob-password"})

    assert response.status_code == 200
    claims = jwt.decode(response.json()["access_token"], SECRET, algorithms=[JWT_ALGORITHM])
    assert claims["sub"] == str(user.user_id)
    assert claims["role"] == "developer"
    assert "exp" in claims


def test_login_email_is_case_insensitive(client, make_user):
    make_user("bob", password="bob-password")

    response = client.post("/auth/login", json={"email": "BOB@test.dev", "password": "bob-password"})

    assert response.status_code == 200


def test_login_wrong_password_and_unknown_email_give_same_401(client, make_user):
    make_user("bob", password="bob-password")

    wrong_password = client.post("/auth/login", json={"email": "bob@test.dev", "password": "nope"})
    unknown_email = client.post("/auth/login", json={"email": "ghost@test.dev", "password": "nope"})

    assert wrong_password.status_code == 401
    assert unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


def test_user_can_log_in_after_registering(client):
    register(client)

    response = client.post("/auth/login", json={"email": "alice@test.dev", "password": "correct-horse"})

    assert response.status_code == 200
    assert response.json()["user"]["username"] == "alice"
