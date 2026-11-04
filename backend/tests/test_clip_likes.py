"""Like and unlike a gameplay clip (CAP-47)."""

import uuid

import pytest

from core.security import create_access_token

from models.clip_like import ClipLike


def _like(client, clip_id, headers):
    return client.put(f"/videos/{clip_id}/like", headers=headers)


def _unlike(client, clip_id, headers):
    return client.delete(f"/videos/{clip_id}/like", headers=headers)


def test_gamer_can_like_a_clip_and_the_count_shows_on_feed_and_clip(
    client, make_user, make_game, make_clip, auth_headers, db
):
    dev = make_user("dev", developer=True)
    gamer = make_user("gamer")
    game = make_game(dev)
    clip = make_clip(game, title="Boss fight")

    liked = _like(client, clip.clip_id, auth_headers(gamer))
    assert liked.status_code == 200
    assert liked.json() == {
        "clip_id": str(clip.clip_id),
        "liked": True,
        "like_count": 1,
    }
    assert db.query(ClipLike).count() == 1

    feed = client.get("/videos/feed").json()
    item = next(row for row in feed["items"] if row["clip_id"] == str(clip.clip_id))
    assert item["like_count"] == 1
    assert item["liked"] is False

    viewed = client.get("/videos/feed", headers=auth_headers(gamer)).json()
    viewed_item = next(row for row in viewed["items"] if row["clip_id"] == str(clip.clip_id))
    assert viewed_item["like_count"] == 1
    assert viewed_item["liked"] is True

    owned = client.get(f"/videos/{clip.clip_id}", headers=auth_headers(dev))
    assert owned.status_code == 200
    assert owned.json()["like_count"] == 1

    listed = client.get("/videos", headers=auth_headers(dev)).json()
    assert listed["items"][0]["like_count"] == 1


def test_repeat_like_is_idempotent(client, make_user, make_game, make_clip, auth_headers, db):
    dev = make_user("dev", developer=True)
    gamer = make_user("gamer")
    clip = make_clip(make_game(dev))
    headers = auth_headers(gamer)

    assert _like(client, clip.clip_id, headers).json()["like_count"] == 1
    again = _like(client, clip.clip_id, headers)
    assert again.status_code == 200
    assert again.json()["like_count"] == 1
    assert again.json()["liked"] is True
    assert db.query(ClipLike).count() == 1


def test_unlike_removes_the_row_and_a_second_unlike_stays_empty(
    client, make_user, make_game, make_clip, auth_headers, db
):
    dev = make_user("dev", developer=True)
    gamer = make_user("gamer")
    other = make_user("other")
    clip = make_clip(make_game(dev))

    _like(client, clip.clip_id, auth_headers(gamer))
    _like(client, clip.clip_id, auth_headers(other))

    removed = _unlike(client, clip.clip_id, auth_headers(gamer))
    assert removed.status_code == 200
    assert removed.json()["liked"] is False
    assert removed.json()["like_count"] == 1

    again = _unlike(client, clip.clip_id, auth_headers(gamer))
    assert again.status_code == 200
    assert again.json()["like_count"] == 1
    assert db.query(ClipLike).count() == 1

    _unlike(client, clip.clip_id, auth_headers(other))
    assert db.query(ClipLike).count() == 0
    assert _unlike(client, clip.clip_id, auth_headers(other)).json()["like_count"] == 0


def test_liked_clips_list_is_only_the_current_gamers_newest_first(
    client, make_user, make_game, make_clip, auth_headers, db
):
    dev = make_user("dev", developer=True)
    gamer = make_user("gamer")
    stranger = make_user("stranger")
    game = make_game(dev, title="Tide Keeper")
    older = make_clip(game, title="Older")
    newer = make_clip(game, title="Newer")

    _like(client, older.clip_id, auth_headers(gamer))
    _like(client, newer.clip_id, auth_headers(gamer))
    _like(client, older.clip_id, auth_headers(stranger))

    # Force an order the two requests could otherwise tie on.
    db.query(ClipLike).filter(
        ClipLike.user_id == gamer.user_id, ClipLike.clip_id == older.clip_id
    ).update({"created_at": "2026-01-01T00:00:00Z"}, synchronize_session=False)
    db.query(ClipLike).filter(
        ClipLike.user_id == gamer.user_id, ClipLike.clip_id == newer.clip_id
    ).update({"created_at": "2026-02-01T00:00:00Z"}, synchronize_session=False)
    db.commit()

    mine = client.get("/me/likes", headers=auth_headers(gamer))
    assert mine.status_code == 200
    body = mine.json()
    assert body["total"] == 2
    assert [item["clip_id"] for item in body["items"]] == [str(newer.clip_id), str(older.clip_id)]
    assert body["items"][0]["game_title"] == "Tide Keeper"
    assert body["items"][0]["title"] == "Newer"
    assert body["items"][0]["like_count"] == 1
    assert body["items"][1]["like_count"] == 2

    theirs = client.get("/me/likes", headers=auth_headers(stranger)).json()
    assert theirs["total"] == 1
    assert theirs["items"][0]["clip_id"] == str(older.clip_id)


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer not-a-token"}, {"Authorization": f"Bearer {create_access_token(uuid.uuid4(), role='player')}"}])
def test_like_requires_a_real_signed_in_gamer(client, make_user, make_game, make_clip, headers):
    dev = make_user("dev", developer=True)
    clip = make_clip(make_game(dev))
    assert _like(client, clip.clip_id, headers).status_code == 401
    assert client.get("/me/likes", headers=headers).status_code == 401


def test_inactive_gamer_cannot_like(client, make_user, make_game, make_clip, auth_headers, db):
    dev = make_user("dev", developer=True)
    gamer = make_user("gamer")
    gamer.is_active = False
    db.commit()
    clip = make_clip(make_game(dev))
    assert _like(client, clip.clip_id, auth_headers(gamer)).status_code == 401


def test_a_like_ranks_that_clip_ahead_of_a_newer_one(
    client, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("dev", developer=True)
    gamer = make_user("gamer")
    liked_clip = make_clip(make_game(dev, title="Glyph Quest"), title="Old")
    newer = make_clip(make_game(dev, title="Greenhouse"), title="New")
    _like(client, liked_clip.clip_id, auth_headers(gamer))

    ranked = client.get("/videos/feed", headers=auth_headers(gamer)).json()
    assert ranked["personalized"] is True
    assert ranked["ranker"] != "recency"
    assert ranked["items"][0]["clip_id"] == str(liked_clip.clip_id)
    assert ranked["items"][0]["recommendation_reason"] == "Because you liked Glyph Quest"
    assert ranked["items"][1]["clip_id"] == str(newer.clip_id)

    plain = client.get("/videos/feed").json()
    assert plain["ranker"] == "recency"
    assert plain["items"][0]["liked"] is False


def test_missing_or_unpublished_clip_is_not_likeable(client, make_user, make_game, make_clip, auth_headers):
    dev = make_user("dev", developer=True)
    gamer = make_user("gamer")
    game = make_game(dev)
    pending = make_clip(game, status="pending_approval")
    headers = auth_headers(gamer)

    assert _like(client, uuid.uuid4(), headers).status_code == 404
    assert _like(client, pending.clip_id, headers).status_code == 404
    assert _unlike(client, pending.clip_id, headers).status_code == 404
