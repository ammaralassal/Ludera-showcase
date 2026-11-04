"""
API tests for in-app notifications (routers/notifications.py): created on
follow and on comment, never for your own actions, and private to their owner.
"""

import uuid
from datetime import datetime, timedelta, timezone

import pytest

from core.security import create_access_token
from models.notification import Notification
from models.post import Post


def signed_in(user):
    """Act as `user`: a real token in a Bearer header (see conftest.auth_headers)."""
    return {"Authorization": f"Bearer {create_access_token(user.user_id, role='player')}"}


def follow(client, follower, target):
    return client.post(f"/follows/users/{target.user_id}", headers=signed_in(follower))


def notifications_of(client, user, **params):
    response = client.get(
        f"/users/{user.user_id}/notifications", headers=signed_in(user), params=params
    )
    assert response.status_code == 200, response.text
    return response.json()


def unread_count(client, user):
    response = client.get(
        f"/users/{user.user_id}/notifications/unread-count", headers=signed_in(user)
    )
    assert response.status_code == 200, response.text
    return response.json()["unread_count"]


@pytest.fixture
def make_post(db):
    def _make_post(developer, body="Demo is live"):
        post = Post(developer_id=developer.user_id, body=body)
        db.add(post)
        db.commit()
        db.refresh(post)
        return post

    return _make_post


@pytest.fixture
def studio_content(make_user, make_game, make_clip, make_post):
    """A developer with one live clip and one post, ready to be commented on."""
    studio = make_user("studio", developer=True)
    game = make_game(studio)
    return {
        "studio": studio,
        "game": game,
        "clip": make_clip(game),
        "post": make_post(studio),
    }


def comment_on(client, author, kind, target, body="Love the art style!"):
    prefix, target_id = ("videos", target.clip_id) if kind == "clip" else ("posts", target.post_id)
    response = client.post(
        f"/{prefix}/{target_id}/comments", json={"body": body}, headers=signed_in(author)
    )
    assert response.status_code == 201, response.text
    return response.json()


# ---------------------------------------------------------------------------
# Created on follow
# ---------------------------------------------------------------------------

def test_follow_creates_one_notification_for_the_followed_user(client, make_user):
    alice = make_user("alice")
    bob = make_user("bob")

    assert follow(client, alice, bob).status_code == 200

    data = notifications_of(client, bob)
    assert data["total"] == 1
    assert data["unread_count"] == 1
    [item] = data["items"]
    assert item["type"] == "follow"
    assert item["target_kind"] == "profile"
    assert item["actor"]["user_id"] == str(alice.user_id)
    assert item["actor"]["username"] == "alice"
    assert item["link"] == "/user/alice"
    assert item["is_read"] is False
    assert item["created_at"]

    # The follower is not notified.
    assert notifications_of(client, alice)["total"] == 0


def test_following_again_does_not_duplicate_the_notification(client, make_user):
    alice = make_user("alice")
    bob = make_user("bob")

    follow(client, alice, bob)
    follow(client, alice, bob)  # already following: no-op
    client.delete(f"/follows/users/{bob.user_id}", headers=signed_in(alice))
    follow(client, alice, bob)  # unfollow + follow again

    assert notifications_of(client, bob)["total"] == 1


# ---------------------------------------------------------------------------
# Created on comment
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("kind", ["clip", "post"])
def test_comment_creates_one_notification_for_the_owner(client, make_user, studio_content, kind):
    alice = make_user("alice")
    studio = studio_content["studio"]
    target = studio_content[kind]

    comment_on(client, alice, kind, target, body="Love the art style!")

    data = notifications_of(client, studio)
    assert data["total"] == 1
    [item] = data["items"]
    assert item["type"] == "comment"
    assert item["target_kind"] == kind
    assert item["actor"]["username"] == "alice"
    assert item["comment_preview"] == "Love the art style!"
    if kind == "clip":
        game = studio_content["game"]
        assert item["link"] == f"/game/{game.game_id}?clip={target.clip_id}"
    else:
        assert item["link"] == f"/post/{target.post_id}"

    # The commenter is not notified.
    assert notifications_of(client, alice)["total"] == 0


def test_long_comment_preview_is_shortened(client, make_user, studio_content):
    alice = make_user("alice")
    comment_on(client, alice, "post", studio_content["post"], body="x" * 500)

    [item] = notifications_of(client, studio_content["studio"])["items"]
    assert len(item["comment_preview"]) <= 80
    assert item["comment_preview"].endswith("…")


def test_deleting_a_comment_removes_its_notification(client, make_user, studio_content):
    alice = make_user("alice")
    studio = studio_content["studio"]
    comment = comment_on(client, alice, "post", studio_content["post"])

    response = client.delete(f"/comments/{comment['comment_id']}", headers=signed_in(alice))

    assert response.status_code == 204
    assert notifications_of(client, studio)["total"] == 0


# ---------------------------------------------------------------------------
# No self-notification
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("kind", ["clip", "post"])
def test_no_notification_for_commenting_on_your_own_content(client, studio_content, db, kind):
    studio = studio_content["studio"]

    comment_on(client, studio, kind, studio_content[kind])

    assert notifications_of(client, studio)["total"] == 0
    assert db.query(Notification).count() == 0


def test_no_notification_for_trying_to_follow_yourself(client, make_user, db):
    alice = make_user("alice")

    assert follow(client, alice, alice).status_code == 400

    assert db.query(Notification).count() == 0


# ---------------------------------------------------------------------------
# List, unread count, mark as read
# ---------------------------------------------------------------------------

def test_list_is_newest_first(client, make_user, studio_content, db):
    alice = make_user("alice")
    bob = make_user("bob")
    studio = studio_content["studio"]

    follow(client, alice, studio)
    comment_on(client, bob, "post", studio_content["post"])
    follow(client, bob, studio)

    # Spread the rows a minute apart, in the order they were created, so the
    # test does not depend on clock resolution.
    rows = db.query(Notification).all()
    order = {("follow", alice.user_id): 0, ("comment", bob.user_id): 1, ("follow", bob.user_id): 2}
    start = datetime.now(timezone.utc) - timedelta(hours=1)
    for row in rows:
        row.created_at = start + timedelta(minutes=order[(row.type, row.actor_id)])
    db.commit()

    items = notifications_of(client, studio)["items"]
    assert [(i["type"], i["actor"]["username"]) for i in items] == [
        ("follow", "bob"),
        ("comment", "bob"),
        ("follow", "alice"),
    ]


def test_mark_one_as_read(client, make_user):
    alice = make_user("alice")
    bob = make_user("bob")
    carol = make_user("carol")
    follow(client, alice, bob)
    follow(client, carol, bob)
    first = notifications_of(client, bob)["items"][0]

    response = client.post(
        f"/notifications/{first['notification_id']}/read", headers=signed_in(bob)
    )

    assert response.status_code == 200
    assert response.json()["is_read"] is True
    assert unread_count(client, bob) == 1
    [still_unread] = notifications_of(client, bob, unread_only=True)["items"]
    assert still_unread["notification_id"] != first["notification_id"]


def test_mark_all_as_read_sets_unread_count_to_zero(client, make_user, studio_content):
    alice = make_user("alice")
    studio = studio_content["studio"]
    follow(client, alice, studio)
    comment_on(client, alice, "clip", studio_content["clip"])
    comment_on(client, alice, "post", studio_content["post"])
    assert unread_count(client, studio) == 3

    response = client.post(
        f"/users/{studio.user_id}/notifications/read-all", headers=signed_in(studio)
    )

    assert response.status_code == 200
    assert response.json() == {"unread_count": 0}
    assert unread_count(client, studio) == 0
    data = notifications_of(client, studio)
    assert data["total"] == 3  # still listed, just read
    assert all(i["is_read"] for i in data["items"])


# ---------------------------------------------------------------------------
# Privacy
# ---------------------------------------------------------------------------

@pytest.mark.parametrize(
    "method, path",
    [
        ("get", "/users/{owner}/notifications"),
        ("get", "/users/{owner}/notifications/unread-count"),
        ("post", "/users/{owner}/notifications/read-all"),
    ],
)
def test_cannot_access_another_users_notifications(client, make_user, method, path):
    alice = make_user("alice")
    bob = make_user("bob")
    follow(client, alice, bob)  # bob has one unread notification

    response = getattr(client, method)(path.format(owner=bob.user_id), headers=signed_in(alice))

    assert response.status_code == 403
    assert unread_count(client, bob) == 1


def test_cannot_mark_another_users_notification_as_read(client, make_user):
    alice = make_user("alice")
    bob = make_user("bob")
    follow(client, alice, bob)
    [item] = notifications_of(client, bob)["items"]

    response = client.post(
        f"/notifications/{item['notification_id']}/read", headers=signed_in(alice)
    )

    assert response.status_code == 403
    assert unread_count(client, bob) == 1


def test_signed_in_user_only_sees_their_own_notifications(client, make_user):
    alice = make_user("alice")
    bob = make_user("bob")
    carol = make_user("carol")
    follow(client, alice, bob)
    follow(client, alice, carol)

    items = notifications_of(client, bob)["items"]

    assert len(items) == 1
    assert items[0]["link"] == "/user/alice"


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer not-a-token"},
        # The old pre-JWT header is no longer trusted.
        {"X-User-Id": str(uuid.uuid4())},
    ],
)
def test_notifications_require_sign_in(client, make_user, headers):
    bob = make_user("bob")

    response = client.get(f"/users/{bob.user_id}/notifications", headers=headers)

    assert response.status_code == 401


def test_marking_a_missing_notification_returns_404(client, make_user):
    bob = make_user("bob")

    response = client.post(f"/notifications/{uuid.uuid4()}/read", headers=signed_in(bob))

    assert response.status_code == 404
