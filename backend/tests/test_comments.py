"""
API tests for comment threads (routers/comments.py) and the comment counts
on post and clip feeds.

Runs against in-memory SQLite, so no Docker/Postgres is needed:

    cd backend && uv run python -m pytest tests/test_comments.py -q
"""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from core.security import create_access_token
from db.base import Base
from db.deps import get_db
from models.clip_watch import ClipWatchEvent
from models.clip_like import ClipLike
from models.comment import Comment
from models.developer_profile import DeveloperProfile
from models.game import Game
from models.notification import Notification
from models.post import Post
from models.role import Role
from models.user import User
from models.user_roles import UserRole
from models.video_clip import VideoClip
from routers import comments, posts, videos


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
        Game.__table__,
        VideoClip.__table__,
        ClipWatchEvent.__table__,
        ClipLike.__table__,
        Post.__table__,
        Comment.__table__,
        # A new comment notifies the clip/post owner.
        Notification.__table__,
    ]
    Base.metadata.create_all(engine, tables=tables)
    Session = sessionmaker(bind=engine)

    app = FastAPI()
    app.include_router(comments.router)
    app.include_router(posts.router)
    app.include_router(videos.router)

    def override_get_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    db = Session()
    studio = User(user_id=uuid.uuid4(), username="neon_games", email="n@x.io", password_hash="x")
    alice = User(user_id=uuid.uuid4(), username="alice", email="a@x.io", password_hash="x")
    bob = User(user_id=uuid.uuid4(), username="bob", email="b@x.io", password_hash="x")
    banned = User(
        user_id=uuid.uuid4(), username="banned", email="z@x.io", password_hash="x", is_active=False
    )
    db.add_all([studio, alice, bob, banned])
    db.add(DeveloperProfile(user_id=studio.user_id, studio_name="Neon Games"))

    game = Game(
        game_id=uuid.uuid4(), developer_id=studio.user_id, title="Circuit Breaker",
        platform="PC", status="released", approval_status="approved",
    )
    db.add(game)

    def clip(status):
        cid = uuid.uuid4()
        return VideoClip(
            clip_id=cid, game_id=game.game_id, developer_id=studio.user_id,
            title=f"{status} clip", s3_key=f"clips/{cid}.mp4",
            playback_url=f"https://cdn.example/{cid}.mp4", file_size_bytes=1, status=status,
        )

    live_clip, pending_clip = clip("active"), clip("pending_approval")
    post = Post(post_id=uuid.uuid4(), developer_id=studio.user_id, body="Demo is live")
    db.add_all([live_clip, pending_clip, post])
    db.commit()

    ids = {
        "studio": str(studio.user_id),
        "alice": str(alice.user_id),
        "bob": str(bob.user_id),
        "banned": str(banned.user_id),
        "clip": str(live_clip.clip_id),
        "pending_clip": str(pending_clip.clip_id),
        "post": str(post.post_id),
    }
    db.close()
    yield TestClient(app), ids, Session


def _as(user_id):
    return {"Authorization": f"Bearer {create_access_token(user_id, role='player')}"}


TARGETS = [("videos", "clip"), ("posts", "post")]


@pytest.mark.parametrize("prefix, key", TARGETS)
def test_empty_thread(ctx, prefix, key):
    client, ids, _ = ctx
    res = client.get(f"/{prefix}/{ids[key]}/comments")
    assert res.status_code == 200
    assert res.json() == {"items": [], "total": 0, "order": "newest"}


@pytest.mark.parametrize("prefix, key", TARGETS)
def test_signed_in_user_comments_and_it_persists(ctx, prefix, key):
    client, ids, Session = ctx
    res = client.post(
        f"/{prefix}/{ids[key]}/comments", json={"body": "  Love the art style!  "},
        headers=_as(ids["alice"]),
    )
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["body"] == "Love the art style!"
    assert data["author"]["username"] == "alice"
    assert data["author"]["display_name"] == "alice"
    assert data[f"{key}_id"] == ids[key]
    assert data["created_at"]

    db = Session()
    row = db.query(Comment).one()
    assert str(row.author_id) == ids["alice"]
    assert str(getattr(row, f"{key}_id")) == ids[key]
    db.close()

    thread = client.get(f"/{prefix}/{ids[key]}/comments").json()
    assert thread["total"] == 1
    assert thread["items"][0]["comment_id"] == data["comment_id"]


def test_developer_author_shows_studio_name(ctx):
    client, ids, _ = ctx
    res = client.post(
        f"/posts/{ids['post']}/comments", json={"body": "Thanks all!"}, headers=_as(ids["studio"])
    )
    assert res.json()["author"]["display_name"] == "Neon Games"


@pytest.mark.parametrize("prefix, key", TARGETS)
@pytest.mark.parametrize("who", ["missing", "not-a-uuid", "unknown", "banned"])
def test_unauthenticated_cannot_comment(ctx, prefix, key, who):
    client, ids, Session = ctx
    headers = {
        "missing": {},
        "not-a-uuid": _as("not-a-uuid"),
        "unknown": _as(str(uuid.uuid4())),
        "banned": _as(ids["banned"]),
    }[who]
    res = client.post(f"/{prefix}/{ids[key]}/comments", json={"body": "hi"}, headers=headers)
    assert res.status_code == 401

    db = Session()
    assert db.query(Comment).count() == 0
    db.close()


@pytest.mark.parametrize("body", ["", "   ", "\n\t", "x" * 1001])
def test_invalid_body_rejected(ctx, body):
    client, ids, Session = ctx
    res = client.post(
        f"/posts/{ids['post']}/comments", json={"body": body}, headers=_as(ids["alice"])
    )
    assert res.status_code == 422
    assert any(err["loc"][-1] == "body" for err in res.json()["detail"])

    db = Session()
    assert db.query(Comment).count() == 0
    db.close()


def test_unknown_or_non_public_targets_404(ctx):
    client, ids, _ = ctx
    missing = str(uuid.uuid4())
    assert client.get(f"/posts/{missing}/comments").status_code == 404
    assert client.get(f"/videos/{missing}/comments").status_code == 404
    # A clip that isn't live yet has no public thread.
    assert client.get(f"/videos/{ids['pending_clip']}/comments").status_code == 404
    res = client.post(
        f"/videos/{ids['pending_clip']}/comments", json={"body": "hi"}, headers=_as(ids["alice"])
    )
    assert res.status_code == 404


def _seed_thread(Session, ids):
    """Three post comments with distinct timestamps: a (oldest) .. c (newest)."""
    now = datetime.now(timezone.utc)
    db = Session()
    for i, body in enumerate(["a", "b", "c"]):
        db.add(Comment(
            author_id=uuid.UUID(ids["alice"]), post_id=uuid.UUID(ids["post"]),
            body=body, created_at=now - timedelta(minutes=3 - i),
        ))
    db.commit()
    db.close()


def test_thread_order_and_pagination(ctx):
    client, ids, Session = ctx
    _seed_thread(Session, ids)
    url = f"/posts/{ids['post']}/comments"

    assert [c["body"] for c in client.get(url).json()["items"]] == ["c", "b", "a"]
    oldest = client.get(url, params={"order": "oldest"}).json()
    assert [c["body"] for c in oldest["items"]] == ["a", "b", "c"]
    assert oldest["order"] == "oldest"

    page = client.get(url, params={"order": "oldest", "limit": 1, "offset": 1}).json()
    assert [c["body"] for c in page["items"]] == ["b"]
    assert page["total"] == 3


@pytest.mark.parametrize("params", [{"order": "random"}, {"limit": 0}, {"limit": 101}, {"offset": -1}])
def test_thread_rejects_bad_query(ctx, params):
    client, ids, _ = ctx
    assert client.get(f"/posts/{ids['post']}/comments", params=params).status_code == 422


def test_author_deletes_own_comment(ctx):
    client, ids, _ = ctx
    cid = client.post(
        f"/posts/{ids['post']}/comments", json={"body": "oops"}, headers=_as(ids["alice"])
    ).json()["comment_id"]

    assert client.delete(f"/comments/{cid}", headers=_as(ids["alice"])).status_code == 204
    assert client.get(f"/posts/{ids['post']}/comments").json()["total"] == 0
    assert client.delete(f"/comments/{cid}", headers=_as(ids["alice"])).status_code == 404


def test_cannot_delete_someone_elses_comment(ctx):
    client, ids, _ = ctx
    cid = client.post(
        f"/posts/{ids['post']}/comments", json={"body": "mine"}, headers=_as(ids["alice"])
    ).json()["comment_id"]

    assert client.delete(f"/comments/{cid}", headers=_as(ids["bob"])).status_code == 403
    assert client.delete(f"/comments/{cid}").status_code == 401
    assert client.get(f"/posts/{ids['post']}/comments").json()["total"] == 1


def test_counts_on_cards_match_database(ctx):
    client, ids, _ = ctx
    for body in ("one", "two"):
        client.post(f"/posts/{ids['post']}/comments", json={"body": body}, headers=_as(ids["alice"]))
    client.post(f"/videos/{ids['clip']}/comments", json={"body": "clip!"}, headers=_as(ids["bob"]))

    post_feed = client.get("/posts/feed").json()
    assert post_feed["items"][0]["comments_count"] == 2

    clip_feed = client.get("/videos/feed").json()
    assert [c["comments_count"] for c in clip_feed["items"]] == [1]

    cid = client.get(f"/posts/{ids['post']}/comments").json()["items"][0]["comment_id"]
    client.delete(f"/comments/{cid}", headers=_as(ids["alice"]))
    assert client.get("/posts/feed").json()["items"][0]["comments_count"] == 1


def test_database_requires_exactly_one_target(ctx):
    _, ids, Session = ctx
    for target in ({}, {"clip_id": uuid.UUID(ids["clip"]), "post_id": uuid.UUID(ids["post"])}):
        db = Session()
        db.add(Comment(author_id=uuid.UUID(ids["alice"]), body="x", **target))
        with pytest.raises(IntegrityError):
            db.commit()
        db.close()
