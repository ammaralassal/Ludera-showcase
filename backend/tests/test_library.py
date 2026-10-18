"""Player library: save a game, see it again, remove it."""

import uuid
from datetime import datetime

from sqlalchemy import text

from db.migrations import run_migrations
from models.developer_profile import DeveloperProfile
from models.users_game_list import UsersGameList


def test_save_lists_and_remove_round_trip(client, db, make_user, make_game, auth_headers):
    dev = make_user("aurora", developer=True)
    player = make_user("player")
    other = make_user("other")
    game = make_game(dev, title="Glyph Quest")
    game.cover_image_url = "https://example.com/glyph.png"
    db.add(DeveloperProfile(user_id=dev.user_id, studio_name="Aurora Studio"))
    db.commit()

    missing = client.put(f"/library/games/{uuid.uuid4()}", headers=auth_headers(player))
    assert missing.status_code == 404

    created = client.put(f"/library/games/{game.game_id}", headers=auth_headers(player))
    assert created.status_code == 201
    assert created.json()["saved"] is True

    again = client.put(f"/library/games/{game.game_id}", headers=auth_headers(player))
    assert again.status_code == 200
    assert db.query(UsersGameList).count() == 1

    status = client.get(f"/library/games/{game.game_id}", headers=auth_headers(player))
    assert status.json() == {"saved": True}

    library = client.get("/library", headers=auth_headers(player))
    assert library.status_code == 200
    assert library.json() == [
        {
            "game_id": str(game.game_id),
            "title": "Glyph Quest",
            "cover_image_url": "https://example.com/glyph.png",
            "developer_username": "aurora",
            "studio_name": "Aurora Studio",
            "saved_at": created.json()["saved_at"],
        }
    ]

    assert client.get("/library", headers=auth_headers(other)).json() == []
    assert client.get(
        f"/library/games/{game.game_id}", headers=auth_headers(other)
    ).json() == {"saved": False}

    removed = client.delete(f"/library/games/{game.game_id}", headers=auth_headers(player))
    assert removed.status_code == 204
    assert client.delete(f"/library/games/{game.game_id}", headers=auth_headers(player)).status_code == 204
    assert client.get("/library", headers=auth_headers(player)).json() == []
    assert client.get(
        f"/library/games/{game.game_id}", headers=auth_headers(player)
    ).json() == {"saved": False}


def test_library_requires_a_signed_in_player(client, db, make_user, make_game, auth_headers):
    dev = make_user("aurora", developer=True)
    game = make_game(dev, title="Glyph Quest")
    player = make_user("player")
    player.is_active = False
    db.commit()

    for method, path in (
        ("get", "/library"),
        ("get", f"/library/games/{game.game_id}"),
        ("put", f"/library/games/{game.game_id}"),
        ("delete", f"/library/games/{game.game_id}"),
    ):
        anonymous = getattr(client, method)(path)
        assert anonymous.status_code == 401
        assert anonymous.json()["detail"] == "Sign in to continue."

        banned = getattr(client, method)(path, headers=auth_headers(player))
        assert banned.status_code == 401


def test_pending_game_cannot_be_saved(client, make_user, make_game, auth_headers):
    dev = make_user("aurora", developer=True)
    player = make_user("player")
    pending = make_game(dev, title="Unreleased", approval_status="pending_approval")

    response = client.put(f"/library/games/{pending.game_id}", headers=auth_headers(player))

    assert response.status_code == 404
    assert client.get("/library", headers=auth_headers(player)).json() == []


def test_newer_save_is_listed_first(client, db, make_user, make_game, auth_headers):
    dev = make_user("aurora", developer=True)
    player = make_user("player")
    first = make_game(dev, title="First")
    second = make_game(dev, title="Second")

    client.put(f"/library/games/{first.game_id}", headers=auth_headers(player))
    client.put(f"/library/games/{second.game_id}", headers=auth_headers(player))
    rows = db.query(UsersGameList).filter(UsersGameList.user_id == player.user_id).all()
    by_game = {row.game_id: row for row in rows}
    by_game[first.game_id].saved_at = datetime(2026, 1, 1)
    by_game[second.game_id].saved_at = datetime(2026, 2, 1)
    db.commit()

    titles = [game["title"] for game in client.get("/library", headers=auth_headers(player)).json()]
    assert titles == ["Second", "First"]


def test_a_saved_game_is_labeled_on_the_feed(
    client, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    player = make_user("player")
    saved = make_game(dev, title="Glyph Quest")
    other = make_game(dev, title="Greenhouse")
    make_clip(saved)
    make_clip(other)
    assert client.put(
        f"/library/games/{saved.game_id}", headers=auth_headers(player)
    ).status_code == 201

    feed = client.get("/videos/feed", params={"viewer_id": str(player.user_id)})

    assert feed.status_code == 200
    body = feed.json()
    assert body["ranker"] == "rules"
    assert body["personalized"] is True
    assert body["items"][0]["game_id"] == str(saved.game_id)
    reasons = {item["game_id"]: item["recommendation_reason"] for item in body["items"]}
    assert reasons[str(saved.game_id)] == "Because you saved Glyph Quest"
    assert reasons[str(other.game_id)] is None


def test_old_library_table_is_rebuilt_for_players(db, make_user):
    dev = make_user("aurora", developer=True)
    db.execute(text("DROP TABLE users_game_list"))
    db.execute(text(
        "CREATE TABLE users_game_list ("
        "game_id UUID PRIMARY KEY, "
        "developer_id UUID NOT NULL REFERENCES users(user_id))"
    ))
    db.execute(
        text("INSERT INTO users_game_list (game_id, developer_id) VALUES (:g, :d)"),
        {"g": str(uuid.uuid4()), "d": str(dev.user_id)},
    )
    db.commit()

    run_migrations(db)
    run_migrations(db)

    columns = {
        row[0]
        for row in db.execute(text(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_name = 'users_game_list'"
        ))
    }
    assert columns == {"user_id", "game_id", "saved_at"}
    assert db.execute(text("SELECT COUNT(*) FROM users_game_list")).scalar() == 0
    constraints = {
        row[0]
        for row in db.execute(text(
            "SELECT constraint_type FROM information_schema.table_constraints "
            "WHERE table_name = 'users_game_list'"
        ))
    }
    assert "PRIMARY KEY" in constraints
