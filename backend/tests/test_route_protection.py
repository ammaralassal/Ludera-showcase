"""CAP-57: protected routes use the user from the token, never a client-sent id."""

import uuid
from datetime import datetime, timedelta, timezone

import jwt
import pytest

from core.security import JWT_ALGORITHM, create_access_token

SECRET = "test-only-jwt-secret-key-not-for-real-use"


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# get_current_user: 401 for missing, expired, or invalid tokens
# ---------------------------------------------------------------------------

def test_no_token_returns_401(client):
    response = client.get("/games/my")

    assert response.status_code == 401


def test_expired_token_returns_401(client, make_user):
    dev = make_user("aurora", developer=True)
    expired = create_access_token(dev.user_id, "developer", expires_minutes=-1)

    response = client.get("/games/my", headers=bearer(expired))

    assert response.status_code == 401
    assert "expired" in response.json()["detail"].lower()


def test_garbage_token_returns_401(client):
    response = client.get("/games/my", headers=bearer("not-a-jwt"))

    assert response.status_code == 401


def test_token_signed_with_another_key_returns_401(client, make_user):
    dev = make_user("aurora", developer=True)
    forged = jwt.encode(
        {"sub": str(dev.user_id), "role": "admin", "exp": datetime.now(timezone.utc) + timedelta(hours=1)},
        "some-other-secret-key-that-is-long-enough",
        algorithm=JWT_ALGORITHM,
    )

    response = client.get("/games/my", headers=bearer(forged))

    assert response.status_code == 401


def test_auth_me_returns_the_signed_in_user(client, make_user, auth_headers):
    dev = make_user("aurora", developer=True)

    response = client.get("/auth/me", headers=auth_headers(dev))

    assert response.status_code == 200
    assert response.json()["username"] == "aurora"
    assert response.json()["role"] == "developer"


# ---------------------------------------------------------------------------
# require_role: 403 for the wrong role
# ---------------------------------------------------------------------------

def test_player_gets_403_on_developer_route(client, make_user, auth_headers):
    player = make_user("player")

    response = client.get("/games/my", headers=auth_headers(player))

    assert response.status_code == 403


def test_developer_gets_403_on_admin_route(client, make_user, auth_headers):
    dev = make_user("aurora", developer=True)

    response = client.get("/admin/games/pending", headers=auth_headers(dev))

    assert response.status_code == 403


def test_admin_can_use_admin_route(client, make_user, auth_headers, make_game):
    admin = make_user("boss", admin=True)
    dev = make_user("aurora", developer=True)
    make_game(dev, title="Waiting Game", approval_status="pending_approval")

    response = client.get("/admin/games/pending", headers=auth_headers(admin))

    assert response.status_code == 200
    assert [g["title"] for g in response.json()] == ["Waiting Game"]


def test_role_claim_in_token_does_not_grant_a_role(client, make_user):
    # The role is checked in the database, so a token that *says* admin is not enough.
    player = make_user("player")
    token = create_access_token(player.user_id, role="admin")

    response = client.get("/admin/games/pending", headers=bearer(token))

    assert response.status_code == 403


# ---------------------------------------------------------------------------
# Spoofed ids have no effect
# ---------------------------------------------------------------------------

def test_spoofed_developer_header_without_token_is_401(client, make_user):
    dev = make_user("aurora", developer=True)

    response = client.get("/games/my", headers={"X-Developer-Id": str(dev.user_id)})

    assert response.status_code == 401


def test_spoofed_developer_header_cannot_act_as_that_developer(client, make_user, auth_headers):
    dev = make_user("aurora", developer=True)
    player = make_user("player")

    response = client.post(
        "/games/",
        json={"title": "Hijacked", "platform": "PC"},
        headers={**auth_headers(player), "X-Developer-Id": str(dev.user_id)},
    )

    assert response.status_code == 403


def test_spoofed_admin_header_cannot_moderate(client, make_user, auth_headers):
    admin = make_user("boss", admin=True)
    player = make_user("player")

    response = client.get(
        "/admin/games/pending",
        headers={**auth_headers(player), "X-Admin-Id": str(admin.user_id)},
    )

    assert response.status_code == 403


def test_spoofed_current_user_id_query_is_ignored(client, make_user, auth_headers):
    alice = make_user("alice")
    bob = make_user("bob")
    carol = make_user("carol")

    # Carol is signed in but asks to follow bob "as alice".
    client.post(
        f"/follows/users/{bob.user_id}",
        params={"current_user_id": str(alice.user_id)},
        headers=auth_headers(carol),
    )

    carol_follows = client.get(f"/follows/users/{bob.user_id}/status", headers=auth_headers(carol))
    alice_follows = client.get(f"/follows/users/{bob.user_id}/status", headers=auth_headers(alice))
    assert carol_follows.json()["is_following"] is True
    assert alice_follows.json()["is_following"] is False


def test_spoofed_user_id_in_profile_body_is_refused(client, make_user, auth_headers):
    victim = make_user("victim", developer=True)
    attacker = make_user("attacker", developer=True)

    response = client.post(
        "/profiles/",
        json={"user_id": str(victim.user_id), "studio_name": "Evil Studio"},
        headers=auth_headers(attacker),
    )

    assert response.status_code == 403


def test_profile_is_created_for_the_signed_in_user(client, make_user, auth_headers):
    dev = make_user("aurora", developer=True)

    response = client.post(
        "/profiles/", json={"studio_name": "Aurora Studio"}, headers=auth_headers(dev)
    )

    assert response.status_code == 200
    assert response.json()["user_id"] == str(dev.user_id)


def test_cannot_edit_someone_elses_profile(client, make_user, auth_headers):
    owner = make_user("aurora", developer=True)
    other = make_user("pixel", developer=True)
    client.post("/profiles/", json={"studio_name": "Aurora Studio"}, headers=auth_headers(owner))

    response = client.put(
        "/profiles/aurora", json={"studio_name": "Defaced"}, headers=auth_headers(other)
    )

    assert response.status_code == 403


def test_owner_sees_own_pending_game_but_others_get_404(client, make_user, make_game, auth_headers):
    owner = make_user("aurora", developer=True)
    other = make_user("pixel", developer=True)
    game = make_game(owner, approval_status="pending_approval")

    as_owner = client.get(f"/games/{game.game_id}", headers=auth_headers(owner))
    as_other = client.get(f"/games/{game.game_id}", headers=auth_headers(other))

    assert as_owner.status_code == 200
    assert as_other.status_code == 404


@pytest.mark.parametrize(
    "method, path",
    [
        ("put", "/videos/{clip}/like"),
        ("get", "/me/likes"),
        ("get", "/library"),
        ("put", "/library/games/{game}"),
        ("post", "/videos/{clip}/comments"),
        ("get", "/me/profile"),
        ("post", "/follows/games/{game}"),
        ("post", "/posts"),
        ("get", "/users/{user}/notifications"),
        ("get", "/users/{user}/notifications/unread-count"),
        ("post", "/users/{user}/notifications/read-all"),
        ("post", "/notifications/{notification}/read"),
    ],
)
def test_old_identity_headers_do_not_sign_anyone_in(
    client, make_user, make_game, make_clip, method, path
):
    victim = make_user("victim", developer=True)
    game = make_game(victim)
    clip = make_clip(game)
    headers = {"X-User-Id": str(victim.user_id), "X-Developer-Id": str(victim.user_id)}

    res = client.request(
        method,
        path.format(
            clip=clip.clip_id, game=game.game_id, user=victim.user_id, notification=uuid.uuid4()
        ),
        headers=headers,
        params={"current_user_id": str(victim.user_id)},
        json={"body": "spoofed"} if method == "post" else None,
    )

    assert res.status_code == 401


def test_spoofed_header_cannot_like_as_someone_else(
    client, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("dev", developer=True)
    victim = make_user("victim")
    attacker = make_user("attacker")
    clip = make_clip(make_game(dev))

    res = client.put(
        f"/videos/{clip.clip_id}/like",
        headers={**auth_headers(attacker), "X-User-Id": str(victim.user_id)},
    )

    assert res.status_code == 200
    assert client.get("/me/likes", headers=auth_headers(attacker)).json()["total"] == 1
    assert client.get("/me/likes", headers=auth_headers(victim)).json()["total"] == 0


def test_viewer_id_query_cannot_load_someone_elses_feed(
    client, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("dev", developer=True)
    victim = make_user("victim")
    game = make_game(dev)
    make_clip(game)
    client.post(f"/follows/games/{game.game_id}", headers=auth_headers(victim))

    spoofed = client.get(
        "/videos/feed", params={"viewer_id": str(victim.user_id), "explain": "true"}
    ).json()
    signed_in = client.get(
        "/videos/feed", params={"explain": "true"}, headers=auth_headers(victim)
    ).json()

    assert spoofed.get("trace") is None
    assert signed_in["trace"] is not None
