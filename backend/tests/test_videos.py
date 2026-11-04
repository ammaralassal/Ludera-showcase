from datetime import datetime, timedelta

from services import s3 as s3_service


def test_feed_only_shows_active_clips(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    make_clip(game, title="Active", status="active")
    make_clip(game, title="Pending", status="pending_approval")
    make_clip(game, title="Rejected", status="rejected")
    make_clip(game, title="Deleted", status="deleted")

    response = client.get("/videos/feed")

    assert response.status_code == 200
    body = response.json()
    assert [clip["title"] for clip in body["items"]] == ["Active"]
    assert body["total"] == 1


def test_feed_is_newest_first_and_paginates(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    now = datetime(2026, 9, 30, 12, 0, 0)
    make_clip(game, title="Oldest", uploaded_at=now - timedelta(hours=2))
    make_clip(game, title="Middle", uploaded_at=now - timedelta(hours=1))
    make_clip(game, title="Newest", uploaded_at=now)

    first_page = client.get("/videos/feed", params={"limit": 2, "offset": 0}).json()
    second_page = client.get("/videos/feed", params={"limit": 2, "offset": 2}).json()

    assert [clip["title"] for clip in first_page["items"]] == ["Newest", "Middle"]
    assert [clip["title"] for clip in second_page["items"]] == ["Oldest"]
    assert first_page["total"] == 3


def test_feed_can_filter_by_game(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    game_a = make_game(dev, title="Game A")
    game_b = make_game(dev, title="Game B")
    make_clip(game_a, title="Clip from A")
    make_clip(game_b, title="Clip from B")

    response = client.get("/videos/feed", params={"game_id": str(game_a.game_id)})

    assert [clip["title"] for clip in response.json()["items"]] == ["Clip from A"]


def test_feed_can_filter_by_genre(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    horror = make_game(dev, title="Hollow Signal", genre="Horror")
    cozy = make_game(dev, title="Greenhouse", genre="Cozy")
    make_clip(horror, title="Spooky clip")
    make_clip(cozy, title="Garden clip")

    response = client.get("/videos/feed", params={"genre": "Cozy"})

    body = response.json()
    assert [(c["title"], c["genre"]) for c in body["items"]] == [("Garden clip", "Cozy")]
    assert body["total"] == 1


def test_feed_rejects_unknown_genre(client):
    response = client.get("/videos/feed", params={"genre": "Sports"})

    assert response.status_code == 422


def test_player_cannot_list_developer_clips(client, make_user, auth_headers):
    player = make_user("just_a_player", developer=False)

    response = client.get("/videos", headers=auth_headers(player))

    assert response.status_code == 403


def test_soft_delete_removes_clip_from_feed(client, make_user, make_game, make_clip, auth_headers):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))

    delete_response = client.delete(f"/videos/{clip.clip_id}", headers=auth_headers(dev))
    feed = client.get("/videos/feed").json()

    assert delete_response.status_code == 204
    assert feed["total"] == 0


def test_hard_delete_removes_file_from_storage(
    client, make_user, make_game, make_clip, auth_headers, monkeypatch
):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))

    # Replace the real S3 call with a fake that just records what it was asked to delete.
    deleted_ids = []
    monkeypatch.setattr(s3_service, "delete_clip", lambda clip_id: deleted_ids.append(clip_id))

    response = client.delete(f"/videos/{clip.clip_id}/hard", headers=auth_headers(dev))

    assert response.status_code == 204
    assert deleted_ids == [clip.clip_id]