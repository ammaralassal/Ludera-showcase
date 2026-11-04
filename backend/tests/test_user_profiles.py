"""
API tests for public-profile customisation (routers/user_profiles.py).

Runs against in-memory SQLite, so no Docker/Postgres is needed:

    cd backend && uv run python -m pytest tests/test_user_profiles.py -q
"""

import uuid

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from core.security import create_access_token
from db.base import Base
from db.deps import get_db
from models.developer_profile import DeveloperProfile
from models.user import User
from models.user_profile import UserProfile
from routers import user_profiles


def _as(user_id):
    return {"Authorization": f"Bearer {create_access_token(user_id, role='player')}"}


@pytest.fixture()
def ctx():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    tables = [User.__table__, DeveloperProfile.__table__, UserProfile.__table__]
    Base.metadata.create_all(engine, tables=tables)
    Session = sessionmaker(bind=engine)

    app = FastAPI()
    app.include_router(user_profiles.router)

    def override_get_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    db = Session()
    player = User(user_id=uuid.uuid4(), username="player1", email="p@x.io", password_hash="x")
    dev = User(user_id=uuid.uuid4(), username="dev1", email="d@x.io", password_hash="x")
    db.add_all([player, dev])
    db.add(DeveloperProfile(
        user_id=dev.user_id,
        studio_name="Dev Studio",
        bio="We make games.",
        avatar_url="https://img.example/dev.png",
    ))
    db.commit()

    ids = {"player": str(player.user_id), "dev": str(dev.user_id)}
    db.close()
    yield TestClient(app), ids, Session


def _valid(**overrides):
    body = {
        "display_name": "Player One",
        "bio": "Hello!",
        "avatar_url": "https://img.example/a.png",
        "banner_url": "https://img.example/b.jpg",
        "theme": "dark_accent",
    }
    body.update(overrides)
    return body


def test_public_profile_defaults_for_player(ctx):
    client, _, _ = ctx
    res = client.get("/user-profiles/player1")
    assert res.status_code == 200
    data = res.json()
    assert data["display_name"] == "player1"
    assert data["theme"] == "default"
    assert data["is_customized"] is False


def test_developer_falls_back_to_developer_profile(ctx):
    client, _, _ = ctx
    data = client.get("/user-profiles/dev1").json()
    assert data["display_name"] == "Dev Studio"
    assert data["avatar_url"] == "https://img.example/dev.png"
    assert data["bio"] == "We make games."


def test_unknown_user_404(ctx):
    client, _, _ = ctx
    assert client.get("/user-profiles/nobody").status_code == 404


def test_player_can_save_and_public_page_reflects_it(ctx):
    client, ids, Session = ctx
    res = client.put("/me/profile", json=_valid(), headers=_as(ids["player"]))
    assert res.status_code == 200, res.text

    public = client.get("/user-profiles/player1").json()
    assert public["is_customized"] is True
    assert public["theme"] == "dark_accent"
    assert public["avatar_url"] == "https://img.example/a.png"
    assert public["banner_url"] == "https://img.example/b.jpg"
    assert public["bio"] == "Hello!"

    # Stored in user_profiles, not developer_profiles.
    db = Session()
    assert db.query(DeveloperProfile).count() == 1
    assert db.query(UserProfile).count() == 1
    db.close()


def test_saving_does_not_touch_developer_profile(ctx):
    client, ids, Session = ctx
    res = client.put(
        "/me/profile",
        json=_valid(display_name="New Name", avatar_url=None),
        headers=_as(ids["dev"]),
    )
    assert res.status_code == 200
    db = Session()
    dev = db.query(DeveloperProfile).one()
    assert dev.studio_name == "Dev Studio"
    assert dev.avatar_url == "https://img.example/dev.png"
    db.close()


@pytest.mark.parametrize(
    "overrides, field",
    [
        ({"display_name": "   "}, "display_name"),
        ({"bio": "x" * 501}, "bio"),
        ({"avatar_url": "not a url"}, "avatar_url"),
        ({"banner_url": "javascript:alert(1)"}, "banner_url"),
        ({"theme": "neon"}, "theme"),
    ],
)
def test_invalid_input_rejected_and_not_persisted(ctx, overrides, field):
    client, ids, Session = ctx
    res = client.put("/me/profile", json=_valid(**overrides), headers=_as(ids["player"]))
    assert res.status_code == 422
    assert any(err["loc"][-1] == field for err in res.json()["detail"])

    db = Session()
    assert db.query(UserProfile).count() == 0
    db.close()


def test_invalid_update_keeps_previous_values(ctx):
    client, ids, _ = ctx
    headers = _as(ids["player"])
    client.put("/me/profile", json=_valid(), headers=headers)
    res = client.put("/me/profile", json=_valid(bio="x" * 501, theme="studio"), headers=headers)
    assert res.status_code == 422

    public = client.get("/user-profiles/player1").json()
    assert public["bio"] == "Hello!"
    assert public["theme"] == "dark_accent"


def test_blank_urls_clear_images(ctx):
    client, ids, _ = ctx
    headers = _as(ids["player"])
    client.put("/me/profile", json=_valid(), headers=headers)
    res = client.put("/me/profile", json=_valid(avatar_url="", banner_url="  "), headers=headers)
    assert res.status_code == 200
    assert res.json()["avatar_url"] is None
    assert res.json()["banner_url"] is None


@pytest.mark.parametrize(
    "headers",
    [{}, {"Authorization": "Bearer not-a-token"}, _as(uuid.uuid4())],
)
def test_requires_authenticated_user(ctx, headers):
    client, _, _ = ctx
    res = client.put("/me/profile", json=_valid(), headers=headers)
    assert res.status_code == 401
    assert client.get("/me/profile", headers=headers).status_code == 401
