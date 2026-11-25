"""
API tests for the Following feed (routers/following_feed.py): only clips and
posts from developers the signed-in user follows, newest first.

Every request signs in with a real JWT from conftest's `auth_headers`.
"""

from datetime import datetime, timedelta, timezone

import pytest

from models.follows import UserFollowsUser
from models.post import Post

NOW = datetime.now(timezone.utc).replace(microsecond=0)


@pytest.fixture
def follow(db):
    def _follow(follower, developer):
        db.add(UserFollowsUser(follower_id=follower.user_id, followed_id=developer.user_id))
        db.commit()

    return _follow


@pytest.fixture
def make_post(db):
    def _make_post(developer, body="Devlog #1", created_at=None):
        post = Post(developer_id=developer.user_id, body=body)
        if created_at is not None:
            post.created_at = created_at
        db.add(post)
        db.commit()
        db.refresh(post)
        return post

    return _make_post


@pytest.fixture
def following_feed(client, auth_headers):
    def _following_feed(user, **params):
        response = client.get("/feed/following", headers=auth_headers(user), params=params)
        assert response.status_code == 200, response.text
        return response.json()

    return _following_feed


def ago(minutes):
    """A clip upload time (stored without a zone, in UTC) `minutes` ago."""
    return (NOW - timedelta(minutes=minutes)).replace(tzinfo=None)


def ago_aware(minutes):
    """A post publish time (stored with a zone) `minutes` ago."""
    return NOW - timedelta(minutes=minutes)


def summary(feed):
    """(kind, title or body) per item, to compare order at a glance."""
    return [
        (item["kind"], item["clip"]["title"] if item["kind"] == "clip" else item["post"]["body"])
        for item in feed["items"]
    ]


# ---------------------------------------------------------------------------
# What the feed shows
# ---------------------------------------------------------------------------

def test_shows_only_followed_developers_newest_first(
    make_user, make_game, make_clip, make_post, follow, following_feed
):
    player = make_user("player")
    followed = make_user("followed_studio", developer=True)
    stranger = make_user("other_studio", developer=True)
    followed_game = make_game(followed, title="Followed Game")
    stranger_game = make_game(stranger, title="Other Game")
    follow(player, followed)

    make_clip(followed_game, title="Old clip", uploaded_at=ago(60))
    make_post(followed, body="Middle post", created_at=ago_aware(30))
    make_clip(followed_game, title="New clip", uploaded_at=ago(5))
    make_post(followed, body="Newest post", created_at=ago_aware(1))
    # Not followed: never in the feed, however new.
    make_clip(stranger_game, title="Stranger clip", uploaded_at=ago(0))
    make_post(stranger, body="Stranger post", created_at=ago_aware(0))

    feed = following_feed(player)

    assert summary(feed) == [
        ("post", "Newest post"),
        ("clip", "New clip"),
        ("post", "Middle post"),
        ("clip", "Old clip"),
    ]
    assert feed["total"] == 4
    assert feed["following_count"] == 1
    times = [item["published_at"] for item in feed["items"]]
    assert times == sorted(times, reverse=True)


def test_clip_and_post_items_carry_their_details(
    make_user, make_game, make_clip, make_post, follow, following_feed
):
    player = make_user("player")
    studio = make_user("studio", developer=True)
    game = make_game(studio, genre="Puzzle")
    clip = make_clip(game, title="Trailer", uploaded_at=ago(10))
    post = make_post(studio, body="Demo is live", created_at=ago_aware(1))
    follow(player, studio)

    post_item, clip_item = following_feed(player)["items"]

    assert post_item["kind"] == "post"
    assert post_item["clip"] is None
    assert post_item["post"]["post_id"] == str(post.post_id)
    assert post_item["post"]["author"]["username"] == "studio"

    assert clip_item["kind"] == "clip"
    assert clip_item["post"] is None
    assert clip_item["clip"]["clip_id"] == str(clip.clip_id)
    assert clip_item["clip"]["developer_username"] == "studio"
    assert clip_item["clip"]["genre"] == "Puzzle"
    assert clip_item["clip"]["like_count"] == 0
    assert clip_item["clip"]["comments_count"] == 0
    # Clip times get an explicit offset so they sort with posts.
    assert clip_item["published_at"].endswith(("Z", "+00:00"))


@pytest.mark.parametrize("status", ["pending_approval", "rejected", "deleted", "uploading"])
def test_hides_clips_that_are_not_active(
    make_user, make_game, make_clip, follow, following_feed, status
):
    player = make_user("player")
    studio = make_user("studio", developer=True)
    game = make_game(studio)
    make_clip(game, title="Hidden", status=status)
    follow(player, studio)

    feed = following_feed(player)

    assert feed["items"] == []
    assert feed["total"] == 0
    assert feed["following_count"] == 1


def test_paginates_across_clips_and_posts(
    make_user, make_game, make_clip, make_post, follow, following_feed
):
    player = make_user("player")
    studio = make_user("studio", developer=True)
    game = make_game(studio)
    follow(player, studio)
    # Alternate kinds, one minute apart: c0 (newest), p1, c2, p3, c4.
    for minute in range(5):
        if minute % 2 == 0:
            make_clip(game, title=f"c{minute}", uploaded_at=ago(minute))
        else:
            make_post(studio, body=f"p{minute}", created_at=ago_aware(minute))

    first = following_feed(player, limit=2, offset=0)
    second = following_feed(player, limit=2, offset=2)
    third = following_feed(player, limit=2, offset=4)

    assert [s for _, s in summary(first)] == ["c0", "p1"]
    assert [s for _, s in summary(second)] == ["c2", "p3"]
    assert [s for _, s in summary(third)] == ["c4"]
    assert first["total"] == second["total"] == third["total"] == 5


# ---------------------------------------------------------------------------
# Empty states and access
# ---------------------------------------------------------------------------

def test_no_follows_returns_empty_feed(
    make_user, make_game, make_clip, make_post, following_feed
):
    player = make_user("player")
    studio = make_user("studio", developer=True)
    make_clip(make_game(studio))
    make_post(studio)

    feed = following_feed(player)

    assert feed == {"items": [], "total": 0, "following_count": 0}


def test_follows_without_content_is_empty_but_counts_follows(
    make_user, follow, following_feed
):
    player = make_user("player")
    follow(player, make_user("quiet_studio", developer=True))

    feed = following_feed(player)

    assert feed == {"items": [], "total": 0, "following_count": 1}


def test_each_viewer_sees_their_own_follows(
    make_user, make_post, follow, following_feed
):
    alice = make_user("alice")
    bob = make_user("bob")
    studio_a = make_user("studio_a", developer=True)
    studio_b = make_user("studio_b", developer=True)
    make_post(studio_a, body="From A")
    make_post(studio_b, body="From B")
    follow(alice, studio_a)
    follow(bob, studio_b)

    assert summary(following_feed(alice)) == [("post", "From A")]
    assert summary(following_feed(bob)) == [("post", "From B")]


def test_requires_a_token(client):
    assert client.get("/feed/following").status_code == 401


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 51}, {"offset": -1}])
def test_rejects_bad_pagination(client, make_user, auth_headers, params):
    player = make_user("player")

    response = client.get("/feed/following", headers=auth_headers(player), params=params)

    assert response.status_code == 422
