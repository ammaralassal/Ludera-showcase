"""
API tests for studio posts (routers/posts.py).

Runs against in-memory SQLite, so no Docker/Postgres is needed:

    cd backend && uv run python -m pytest tests/test_posts.py -q
"""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from core.security import create_access_token
from db.base import Base
from db.deps import get_db
from models.comment import Comment
from models.developer_profile import DeveloperProfile
from models.follows import UserFollowsUser
from models.game import Game
from models.notification import Notification
from models.post import Post
from models.role import Role
from models.user import User
from models.user_roles import UserRole
from models.video_clip import VideoClip
from routers import posts

DEVELOPER_ROLE_ID = 2


@pytest.fixture()
def ctx():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    tables = [
        User.__table__,
        Role.__table__,
        UserRole.__table__,
        DeveloperProfile.__table__,
        Post.__table__,
        # Post responses carry comments_count; comments reference clips.
        Game.__table__,
        VideoClip.__table__,
        Comment.__table__,
        # Creating a post notifies the author's followers.
        UserFollowsUser.__table__,
        Notification.__table__,
    ]
    Base.metadata.create_all(engine, tables=tables)
    Session = sessionmaker(bind=engine)

    app = FastAPI()
    app.include_router(posts.router)

    def override_get_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    db = Session()
    db.add_all([
        Role(role_id=1, role_name="Player"),
        Role(role_id=DEVELOPER_ROLE_ID, role_name="Developer"),
    ])
    studio = User(user_id=uuid.uuid4(), username="neon_games", email="n@x.io", password_hash="x")
    other = User(user_id=uuid.uuid4(), username="pixel_forge", email="p@x.io", password_hash="x")
    player = User(user_id=uuid.uuid4(), username="player1", email="pl@x.io", password_hash="x")
    db.add_all([studio, other, player])
    db.add_all([
        UserRole(user_id=studio.user_id, role_id=DEVELOPER_ROLE_ID),
        UserRole(user_id=other.user_id, role_id=DEVELOPER_ROLE_ID),
        UserRole(user_id=player.user_id, role_id=1),
    ])
    db.add(DeveloperProfile(
        user_id=studio.user_id,
        studio_name="Neon Games",
        avatar_url="https://img.example/neon.png",
    ))
    db.commit()

    ids = {
        "studio": str(studio.user_id),
        "other": str(other.user_id),
        "player": str(player.user_id),
    }
    db.close()
    yield TestClient(app), ids, Session


def _as(user_id):
    return {"Authorization": f"Bearer {create_access_token(user_id, role='player')}"}


def test_empty_feed_is_really_empty(ctx):
    client, _, _ = ctx
    res = client.get("/posts/feed")
    assert res.status_code == 200
    assert res.json() == {"items": [], "total": 0}


def test_developer_creates_text_post(ctx):
    client, ids, Session = ctx
    res = client.post("/posts", json={"body": "  Demo is live!  "}, headers=_as(ids["studio"]))
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["body"] == "Demo is live!"
    assert data["media_url"] is None
    assert data["media_type"] is None
    assert data["comments_count"] == 0
    assert data["author"] == {
        "user_id": ids["studio"],
        "username": "neon_games",
        "studio_name": "Neon Games",
        "avatar_url": "https://img.example/neon.png",
    }
    # No fabricated engagement fields.
    assert "likes_count" not in data

    db = Session()
    assert db.query(Post).count() == 1
    db.close()

    feed = client.get("/posts/feed").json()
    assert feed["total"] == 1
    assert feed["items"][0]["post_id"] == data["post_id"]


def test_image_post_defaults_media_type(ctx):
    client, ids, _ = ctx
    res = client.post(
        "/posts",
        json={"body": "New area", "media_url": "https://img.example/cave.jpg"},
        headers=_as(ids["studio"]),
    )
    assert res.status_code == 201
    assert res.json()["media_type"] == "image"


def test_media_type_dropped_without_url(ctx):
    client, ids, _ = ctx
    res = client.post(
        "/posts",
        json={"body": "Text only", "media_url": "  ", "media_type": "image"},
        headers=_as(ids["studio"]),
    )
    assert res.status_code == 201
    assert res.json()["media_url"] is None
    assert res.json()["media_type"] is None


def test_author_without_developer_profile_falls_back_to_username(ctx):
    client, ids, _ = ctx
    res = client.post("/posts", json={"body": "hi"}, headers=_as(ids["other"]))
    author = res.json()["author"]
    assert author["studio_name"] == "pixel_forge"
    assert author["avatar_url"] is None


@pytest.mark.parametrize(
    "body, field",
    [
        ({"body": "   "}, "body"),
        ({"body": "x" * 2001}, "body"),
        ({"body": "ok", "media_url": "javascript:alert(1)"}, "media_url"),
        ({"body": "ok", "media_url": "not a url"}, "media_url"),
        ({"body": "ok", "media_url": "https://img.example/a.mp4", "media_type": "video"}, "media_type"),
    ],
)
def test_invalid_post_rejected_and_not_persisted(ctx, body, field):
    client, ids, Session = ctx
    res = client.post("/posts", json=body, headers=_as(ids["studio"]))
    assert res.status_code == 422
    assert any(err["loc"][-1] == field for err in res.json()["detail"])

    db = Session()
    assert db.query(Post).count() == 0
    db.close()


@pytest.mark.parametrize(
    "who, expected",
    [("missing", 401), ("bad-token", 401), ("player", 403), ("unknown", 401)],
)
def test_only_developers_can_post(ctx, who, expected):
    client, ids, Session = ctx
    headers = {
        "missing": {},
        "bad-token": {"Authorization": "Bearer not-a-token"},
        "player": _as(ids["player"]),
        "unknown": _as(str(uuid.uuid4())),
    }[who]
    res = client.post("/posts", json={"body": "hi"}, headers=headers)
    assert res.status_code == expected

    db = Session()
    assert db.query(Post).count() == 0
    db.close()


def _seed_posts(Session, ids):
    """Three posts with explicit, distinct timestamps (newest = 'c')."""
    now = datetime.now(timezone.utc)
    db = Session()
    db.add_all([
        Post(developer_id=uuid.UUID(ids["studio"]), body="a", created_at=now - timedelta(hours=3)),
        Post(developer_id=uuid.UUID(ids["other"]), body="b", created_at=now - timedelta(hours=2)),
        Post(developer_id=uuid.UUID(ids["studio"]), body="c", created_at=now - timedelta(hours=1)),
    ])
    db.commit()
    db.close()


def test_feed_is_newest_first_and_paginated(ctx):
    client, ids, Session = ctx
    _seed_posts(Session, ids)

    feed = client.get("/posts/feed").json()
    assert [p["body"] for p in feed["items"]] == ["c", "b", "a"]
    assert feed["total"] == 3

    page = client.get("/posts/feed", params={"limit": 1, "offset": 1}).json()
    assert [p["body"] for p in page["items"]] == ["b"]
    assert page["total"] == 3


def test_feed_filters_by_developer(ctx):
    client, ids, Session = ctx
    _seed_posts(Session, ids)

    mine = client.get("/posts/feed", params={"developer_id": ids["studio"]}).json()
    assert [p["body"] for p in mine["items"]] == ["c", "a"]
    assert {p["author"]["username"] for p in mine["items"]} == {"neon_games"}

    nobody = client.get("/posts/feed", params={"developer_id": ids["player"]}).json()
    assert nobody == {"items": [], "total": 0}


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 51}, {"offset": -1}])
def test_feed_rejects_bad_pagination(ctx, params):
    client, _, _ = ctx
    assert client.get("/posts/feed", params=params).status_code == 422


def test_developer_deletes_own_post(ctx):
    client, ids, _ = ctx
    post_id = client.post("/posts", json={"body": "oops"}, headers=_as(ids["studio"])).json()["post_id"]

    assert client.delete(f"/posts/{post_id}", headers=_as(ids["studio"])).status_code == 204
    assert client.get("/posts/feed").json()["total"] == 0
    assert client.delete(f"/posts/{post_id}", headers=_as(ids["studio"])).status_code == 404


def test_cannot_delete_someone_elses_post(ctx):
    client, ids, _ = ctx
    post_id = client.post("/posts", json={"body": "mine"}, headers=_as(ids["studio"])).json()["post_id"]

    assert client.delete(f"/posts/{post_id}", headers=_as(ids["other"])).status_code == 404
    assert client.get("/posts/feed").json()["total"] == 1
