"""
API tests for in-app notifications (routers/notifications.py): created on
follow, on comment and on a new post from a followed developer, never for your
own actions, and private to their owner.

Every request signs in with a real JWT from conftest's `auth_headers`; the
user comes from the token only.
"""

import uuid
from datetime import datetime, timedelta, timezone

import pytest

from models.notification import Notification
from models.post import Post


@pytest.fixture
def follow(client, auth_headers):
    def _follow(follower, target):
        return client.post(f"/follows/users/{target.user_id}", headers=auth_headers(follower))

    return _follow


@pytest.fixture
def notifications_of(client, auth_headers):
    def _notifications_of(user, **params):
        response = client.get(
            f"/users/{user.user_id}/notifications", headers=auth_headers(user), params=params
        )
        assert response.status_code == 200, response.text
        return response.json()

    return _notifications_of


@pytest.fixture
def unread_count(client, auth_headers):
    def _unread_count(user):
        response = client.get(
            f"/users/{user.user_id}/notifications/unread-count", headers=auth_headers(user)
        )
        assert response.status_code == 200, response.text
        return response.json()["unread_count"]

    return _unread_count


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


@pytest.fixture
def comment_on(client, auth_headers):
    def _comment_on(author, kind, target, body="Love the art style!"):
        prefix, target_id = (
            ("videos", target.clip_id) if kind == "clip" else ("posts", target.post_id)
        )
        response = client.post(
            f"/{prefix}/{target_id}/comments", json={"body": body}, headers=auth_headers(author)
        )
        assert response.status_code == 201, response.text
        return response.json()

    return _comment_on


# ---------------------------------------------------------------------------
# Created on follow
# ---------------------------------------------------------------------------

def test_follow_creates_one_notification_for_the_followed_user(
    client, make_user, follow, notifications_of
):
    alice = make_user("alice")
    bob = make_user("bob")

    assert follow(alice, bob).status_code == 200

    data = notifications_of(bob)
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
    assert notifications_of(alice)["total"] == 0


def test_following_again_does_not_duplicate_the_notification(
    client, make_user, auth_headers, follow, notifications_of
):
    alice = make_user("alice")
    bob = make_user("bob")

    follow(alice, bob)
    follow(alice, bob)  # already following: no-op
    client.delete(f"/follows/users/{bob.user_id}", headers=auth_headers(alice))
    follow(alice, bob)  # unfollow + follow again

    assert notifications_of(bob)["total"] == 1


# ---------------------------------------------------------------------------
# Created on comment
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("kind", ["clip", "post"])
def test_comment_creates_one_notification_for_the_owner(
    client, make_user, studio_content, kind, notifications_of, comment_on
):
    alice = make_user("alice")
    studio = studio_content["studio"]
    target = studio_content[kind]

    comment_on(alice, kind, target, body="Love the art style!")

    data = notifications_of(studio)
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
    assert notifications_of(alice)["total"] == 0


def test_long_comment_preview_is_shortened(
    client, make_user, studio_content, notifications_of, comment_on
):
    alice = make_user("alice")
    comment_on(alice, "post", studio_content["post"], body="x" * 500)

    [item] = notifications_of(studio_content["studio"])["items"]
    assert len(item["comment_preview"]) <= 80
    assert item["comment_preview"].endswith("…")


def test_deleting_a_comment_removes_its_notification(
    client, make_user, studio_content, auth_headers, notifications_of, comment_on
):
    alice = make_user("alice")
    studio = studio_content["studio"]
    comment = comment_on(alice, "post", studio_content["post"])

    response = client.delete(f"/comments/{comment['comment_id']}", headers=auth_headers(alice))

    assert response.status_code == 204
    assert notifications_of(studio)["total"] == 0


# ---------------------------------------------------------------------------
# No self-notification
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("kind", ["clip", "post"])
def test_no_notification_for_commenting_on_your_own_content(
    client, studio_content, db, kind, notifications_of, comment_on
):
    studio = studio_content["studio"]

    comment_on(studio, kind, studio_content[kind])

    assert notifications_of(studio)["total"] == 0
    assert db.query(Notification).count() == 0


def test_no_notification_for_trying_to_follow_yourself(client, make_user, db, follow):
    alice = make_user("alice")

    assert follow(alice, alice).status_code == 400

    assert db.query(Notification).count() == 0


# ---------------------------------------------------------------------------
# List, unread count, mark as read
# ---------------------------------------------------------------------------

def test_list_is_newest_first(
    client, make_user, studio_content, db, follow, notifications_of, comment_on
):
    alice = make_user("alice")
    bob = make_user("bob")
    studio = studio_content["studio"]

    follow(alice, studio)
    comment_on(bob, "post", studio_content["post"])
    follow(bob, studio)

    # Spread the rows a minute apart, in the order they were created, so the
    # test does not depend on clock resolution.
    rows = db.query(Notification).all()
    order = {("follow", alice.user_id): 0, ("comment", bob.user_id): 1, ("follow", bob.user_id): 2}
    start = datetime.now(timezone.utc) - timedelta(hours=1)
    for row in rows:
        row.created_at = start + timedelta(minutes=order[(row.type, row.actor_id)])
    db.commit()

    items = notifications_of(studio)["items"]
    assert [(i["type"], i["actor"]["username"]) for i in items] == [
        ("follow", "bob"),
        ("comment", "bob"),
        ("follow", "alice"),
    ]


def test_mark_one_as_read(client, make_user, auth_headers, follow, notifications_of, unread_count):
    alice = make_user("alice")
    bob = make_user("bob")
    carol = make_user("carol")
    follow(alice, bob)
    follow(carol, bob)
    first = notifications_of(bob)["items"][0]

    response = client.post(
        f"/notifications/{first['notification_id']}/read", headers=auth_headers(bob)
    )

    assert response.status_code == 200
    assert response.json()["is_read"] is True
    assert unread_count(bob) == 1
    [still_unread] = notifications_of(bob, unread_only=True)["items"]
    assert still_unread["notification_id"] != first["notification_id"]


def test_mark_all_as_read_sets_unread_count_to_zero(
    client, make_user, studio_content, auth_headers, follow, notifications_of, unread_count, comment_on
):
    alice = make_user("alice")
    studio = studio_content["studio"]
    follow(alice, studio)
    comment_on(alice, "clip", studio_content["clip"])
    comment_on(alice, "post", studio_content["post"])
    assert unread_count(studio) == 3

    response = client.post(
        f"/users/{studio.user_id}/notifications/read-all", headers=auth_headers(studio)
    )

    assert response.status_code == 200
    assert response.json() == {"unread_count": 0}
    assert unread_count(studio) == 0
    data = notifications_of(studio)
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
def test_cannot_access_another_users_notifications(
    client, make_user, method, path, auth_headers, follow, unread_count
):
    alice = make_user("alice")
    bob = make_user("bob")
    follow(alice, bob)  # bob has one unread notification

    response = getattr(client, method)(path.format(owner=bob.user_id), headers=auth_headers(alice))

    assert response.status_code == 403
    assert unread_count(bob) == 1


def test_cannot_mark_another_users_notification_as_read(
    client, make_user, auth_headers, follow, notifications_of, unread_count
):
    alice = make_user("alice")
    bob = make_user("bob")
    follow(alice, bob)
    [item] = notifications_of(bob)["items"]

    response = client.post(
        f"/notifications/{item['notification_id']}/read", headers=auth_headers(alice)
    )

    assert response.status_code == 403
    assert unread_count(bob) == 1


def test_signed_in_user_only_sees_their_own_notifications(
    client, make_user, follow, notifications_of
):
    alice = make_user("alice")
    bob = make_user("bob")
    carol = make_user("carol")
    follow(alice, bob)
    follow(alice, carol)

    items = notifications_of(bob)["items"]

    assert len(items) == 1
    assert items[0]["link"] == "/user/alice"


@pytest.mark.parametrize(
    "method, path",
    [
        ("get", "/users/{owner}/notifications"),
        ("get", "/users/{owner}/notifications/unread-count"),
        ("post", "/users/{owner}/notifications/read-all"),
        ("post", "/notifications/{notification}/read"),
    ],
)
@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer not-a-jwt"},
        # The old identity header no longer signs anyone in.
        "x-user-id",
    ],
)
def test_notifications_require_a_token(
    client, make_user, follow, notifications_of, method, path, headers
):
    alice = make_user("alice")
    bob = make_user("bob")
    follow(alice, bob)
    [item] = notifications_of(bob)["items"]
    if headers == "x-user-id":
        headers = {"X-User-Id": str(bob.user_id)}

    response = getattr(client, method)(
        path.format(owner=bob.user_id, notification=item["notification_id"]), headers=headers
    )

    assert response.status_code == 401


def test_marking_a_missing_notification_returns_404(client, make_user, auth_headers):
    bob = make_user("bob")

    response = client.post(f"/notifications/{uuid.uuid4()}/read", headers=auth_headers(bob))

    assert response.status_code == 404


# ---------------------------------------------------------------------------
# Created on new post (Following feed)
# ---------------------------------------------------------------------------

@pytest.fixture
def publish(client, auth_headers):
    def _publish(developer, body="Devlog #2 is up"):
        response = client.post("/posts", json={"body": body}, headers=auth_headers(developer))
        assert response.status_code == 201, response.text
        return response.json()

    return _publish


def test_new_post_notifies_each_follower(
    client, make_user, follow, publish, notifications_of
):
    studio = make_user("studio", developer=True)
    alice = make_user("alice")
    bob = make_user("bob")
    carol = make_user("carol")  # does not follow the studio
    follow(alice, studio)
    follow(bob, studio)

    post = publish(studio)

    for follower in (alice, bob):
        data = notifications_of(follower)
        assert data["total"] == 1
        assert data["unread_count"] == 1
        [item] = data["items"]
        assert item["type"] == "post"
        assert item["target_kind"] == "post"
        assert item["link"] == f"/post/{post['post_id']}"
        assert item["actor"]["user_id"] == str(studio.user_id)
        assert item["actor"]["username"] == "studio"
        assert item["is_read"] is False

    assert notifications_of(carol)["total"] == 0


def test_new_post_does_not_notify_the_author(
    client, make_user, follow, publish, notifications_of
):
    studio = make_user("studio", developer=True)
    alice = make_user("alice")
    follow(alice, studio)
    alice_follow_notices = notifications_of(studio)["total"]

    publish(studio)

    # The studio only has the "alice followed you" notice, nothing for its post.
    assert notifications_of(studio)["total"] == alice_follow_notices == 1
    assert [i["type"] for i in notifications_of(studio)["items"]] == ["follow"]


def test_new_post_without_followers_creates_no_notifications(db, make_user, publish):
    studio = make_user("studio", developer=True)

    publish(studio)

    assert db.query(Notification).count() == 0


def test_each_new_post_gets_its_own_notification(
    client, make_user, follow, publish, notifications_of
):
    studio = make_user("studio", developer=True)
    alice = make_user("alice")
    follow(alice, studio)

    first = publish(studio, body="First")
    second = publish(studio, body="Second")

    links = {item["link"] for item in notifications_of(alice)["items"]}
    assert links == {f"/post/{first['post_id']}", f"/post/{second['post_id']}"}


def test_unfollowed_developer_posts_do_not_notify(
    client, make_user, auth_headers, follow, publish, notifications_of
):
    studio = make_user("studio", developer=True)
    alice = make_user("alice")
    follow(alice, studio)
    client.delete(f"/follows/users/{studio.user_id}", headers=auth_headers(alice))

    publish(studio)

    assert notifications_of(alice)["total"] == 0


def test_deleting_a_post_removes_its_notifications(
    client, make_user, auth_headers, follow, publish, notifications_of
):
    studio = make_user("studio", developer=True)
    alice = make_user("alice")
    follow(alice, studio)
    post = publish(studio)

    response = client.delete(f"/posts/{post['post_id']}", headers=auth_headers(studio))

    assert response.status_code == 204
    assert notifications_of(alice)["total"] == 0
