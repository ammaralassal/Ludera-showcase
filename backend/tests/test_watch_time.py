from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from main import app
from models.clip_watch import ClipWatchEvent
from models.follows import UserFollowsGame
from services.watch_time import hash_client


def test_anonymous_watch_is_stored_and_aggregated(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))

    created = client.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": 4})
    again = client.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": 1.5})
    total = client.get(f"/videos/{clip.clip_id}/watch")

    assert created.status_code == 201
    body = created.json()
    assert body["user_id"] is None
    assert body["clip_id"] == str(clip.clip_id)
    assert body["watched_seconds"] == 4
    assert again.status_code == 201
    assert total.status_code == 200
    assert total.json() == {
        "clip_id": str(clip.clip_id),
        "watched_seconds": 5.5,
        "event_count": 2,
    }


def test_signed_in_watch_records_the_user(client, make_user, make_game, make_clip, auth_headers):
    dev = make_user("aurora", developer=True)
    player = make_user("player")
    clip = make_clip(make_game(dev))

    response = client.post(
        f"/videos/{clip.clip_id}/watch",
        json={"watched_seconds": 5},
        headers=auth_headers(player),
    )

    assert response.status_code == 201
    assert response.json()["user_id"] == str(player.user_id)
    assert response.json()["watched_seconds"] == 5


def test_unknown_or_inactive_clip_is_rejected(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    deleted = make_clip(make_game(dev), status="deleted")
    missing_id = "00000000-0000-0000-0000-000000000000"

    missing = client.post(f"/videos/{missing_id}/watch", json={"watched_seconds": 3})
    inactive = client.post(f"/videos/{deleted.clip_id}/watch", json={"watched_seconds": 3})
    missing_total = client.get(f"/videos/{missing_id}/watch")

    assert missing.status_code == 404
    assert inactive.status_code == 404
    assert missing_total.status_code == 404


def test_aggregate_is_zero_before_any_watch(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))

    body = client.get(f"/videos/{clip.clip_id}/watch").json()

    assert body["watched_seconds"] == 0
    assert body["event_count"] == 0


def test_unknown_duration_caps_at_the_upload_maximum(
    client, db, make_user, make_game, make_clip
):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))
    clip.duration_seconds = None
    db.add(clip)
    db.commit()

    response = client.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": 500})

    assert response.status_code == 201
    assert response.json()["watched_seconds"] == 120


def test_watched_seconds_are_clamped_to_duration(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))

    too_long = client.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": 999})
    negative = client.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": -4})
    total = client.get(f"/videos/{clip.clip_id}/watch").json()

    assert too_long.status_code == 201
    assert too_long.json()["watched_seconds"] == 30
    assert negative.status_code == 204
    assert total["watched_seconds"] == 30
    assert total["event_count"] == 1


def test_non_finite_watch_time_is_rejected(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))

    response = client.post(
        f"/videos/{clip.clip_id}/watch",
        json={"watched_seconds": "NaN"},
    )

    assert response.status_code == 422
    assert client.get(f"/videos/{clip.clip_id}/watch").json()["event_count"] == 0


def test_bad_token_does_not_store_a_watch(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))

    response = client.post(
        f"/videos/{clip.clip_id}/watch",
        json={"watched_seconds": 5},
        headers={"Authorization": "Bearer not-a-token"},
    )

    assert response.status_code == 401
    assert client.get(f"/videos/{clip.clip_id}/watch").json()["event_count"] == 0


def test_feed_without_watch_data_stays_newest_first(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    now = datetime(2026, 10, 1, 12, 0, 0)
    make_clip(game, title="Oldest", uploaded_at=now - timedelta(hours=2))
    make_clip(game, title="Newest", uploaded_at=now)

    feed = client.get("/videos/feed").json()

    assert [clip["title"] for clip in feed["items"]] == ["Newest", "Oldest"]
    assert feed["ranker"] == "recency"


def test_feed_and_homepage_rank_by_recent_watch_volume(
    client, make_user, make_game, make_clip
):
    dev = make_user("aurora", developer=True)
    game = make_game(dev, approval_status="approved")
    now = datetime(2026, 10, 1, 12, 0, 0)
    make_clip(game, title="Quiet", uploaded_at=now)
    older = make_clip(game, title="Older hit", uploaded_at=now - timedelta(hours=3))
    newer = make_clip(game, title="Newer hit", uploaded_at=now - timedelta(hours=1))
    client.post(f"/videos/{older.clip_id}/watch", json={"watched_seconds": 10})
    client.post(f"/videos/{newer.clip_id}/watch", json={"watched_seconds": 10})

    feed = client.get("/videos/feed").json()
    home = client.get("/homepage").json()

    assert [clip["title"] for clip in feed["items"]] == ["Newer hit", "Older hit", "Quiet"]
    assert feed["ranker"] == "watch"
    assert [clip["title"] for clip in home["trending_clips"]] == [
        "Newer hit",
        "Older hit",
        "Quiet",
    ]


def test_watch_volume_outside_the_window_falls_back_to_recency(
    client, db, make_user, make_game, make_clip
):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    now = datetime(2026, 10, 1, 12, 0, 0)
    stale = make_clip(game, title="Stale", uploaded_at=now)
    make_clip(game, title="Fresh", uploaded_at=now - timedelta(days=2))
    db.add(
        ClipWatchEvent(
            clip_id=stale.clip_id,
            watched_seconds=80,
            created_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=8),
        )
    )
    db.commit()

    feed = client.get("/videos/feed").json()

    assert [clip["title"] for clip in feed["items"]] == ["Stale", "Fresh"]
    assert feed["ranker"] == "recency"


def test_followed_feed_is_not_reordered_by_watch_volume(
    client, db, make_user, make_game, make_clip, monkeypatch, auth_headers
):
    dev = make_user("aurora", developer=True)
    other = make_user("other", developer=True)
    player = make_user("player")
    followed = make_game(dev, title="Followed")
    ignored = make_game(other, title="Ignored")
    now = datetime(2026, 10, 1, 12, 0, 0)
    make_clip(followed, title="Followed clip", uploaded_at=now - timedelta(hours=5))
    watched = make_clip(ignored, title="Watched clip", uploaded_at=now - timedelta(hours=1))
    db.add(UserFollowsGame(user_id=player.user_id, game_id=followed.game_id))
    db.commit()
    client.post(f"/videos/{watched.clip_id}/watch", json={"watched_seconds": 20})
    monkeypatch.delenv("JEV_API_KEY", raising=False)

    feed = client.get("/videos/feed", headers=auth_headers(player)).json()

    assert [clip["title"] for clip in feed["items"]] == ["Followed clip", "Watched clip"]
    assert feed["ranker"] == "rules"


def test_anonymous_watch_past_the_budget_is_trimmed_then_dropped(
    client, make_user, make_game, make_clip
):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))  # 30 seconds, so the budget is 60 per hour

    responses = [
        client.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": 25})
        for _ in range(4)
    ]
    total = client.get(f"/videos/{clip.clip_id}/watch").json()

    assert [r.status_code for r in responses] == [201, 201, 201, 204]
    assert responses[2].json()["watched_seconds"] == 10
    assert total["watched_seconds"] == 60
    assert total["event_count"] == 3


def test_watch_budget_is_per_clip_and_per_client(
    client, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    player = make_user("player")
    game = make_game(dev)
    clip = make_clip(game)
    other_clip = make_clip(game, title="Other")
    other_ip = TestClient(app, client=("203.0.113.9", 50000))
    for _ in range(2):
        client.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": 30})

    spent = client.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": 5})
    other_clip_ok = client.post(
        f"/videos/{other_clip.clip_id}/watch", json={"watched_seconds": 5}
    )
    other_ip_ok = other_ip.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": 5})
    signed_in_ok = client.post(
        f"/videos/{clip.clip_id}/watch",
        json={"watched_seconds": 5},
        headers=auth_headers(player),
    )

    assert spent.status_code == 204
    assert other_clip_ok.status_code == 201
    assert other_ip_ok.status_code == 201
    assert signed_in_ok.status_code == 201


def test_signed_in_watch_budget_follows_the_user(
    client, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    player = make_user("player")
    clip = make_clip(make_game(dev))
    other_ip = TestClient(app, client=("203.0.113.9", 50000))
    for _ in range(2):
        client.post(
            f"/videos/{clip.clip_id}/watch",
            json={"watched_seconds": 30},
            headers=auth_headers(player),
        )

    from_new_ip = other_ip.post(
        f"/videos/{clip.clip_id}/watch",
        json={"watched_seconds": 5},
        headers=auth_headers(player),
    )

    assert from_new_ip.status_code == 204


def test_watch_budget_resets_after_the_window(
    client, db, make_user, make_game, make_clip
):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))
    db.add(
        ClipWatchEvent(
            clip_id=clip.clip_id,
            client_hash=hash_client("testclient"),
            watched_seconds=30,
            created_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=2),
        )
    )
    db.add(
        ClipWatchEvent(
            clip_id=clip.clip_id,
            client_hash=hash_client("testclient"),
            watched_seconds=30,
            created_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=2),
        )
    )
    db.commit()

    response = client.post(f"/videos/{clip.clip_id}/watch", json={"watched_seconds": 5})

    assert response.status_code == 201
    assert response.json()["watched_seconds"] == 5
