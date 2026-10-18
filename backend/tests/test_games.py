def test_list_games_only_shows_approved_games(client, make_user, make_game):
    dev = make_user("aurora", developer=True)
    make_game(dev, title="Approved Game", approval_status="approved")
    make_game(dev, title="Pending Game", approval_status="pending_approval")

    response = client.get("/games/")

    assert response.status_code == 200
    titles = [game["title"] for game in response.json()]
    assert titles == ["Approved Game"]


def test_search_games_by_title(client, make_user, make_game):
    dev = make_user("aurora", developer=True)
    make_game(dev, title="Space Farmer")
    make_game(dev, title="Dungeon Chef")

    response = client.get("/games/search", params={"q": "space"})

    assert response.status_code == 200
    titles = [game["title"] for game in response.json()]
    assert titles == ["Space Farmer"]


def test_developer_can_create_game_and_it_starts_pending(client, make_user, auth_headers):
    dev = make_user("aurora", developer=True)

    response = client.post(
        "/games/",
        json={"title": "New Game", "platform": "PC"},
        headers=auth_headers(dev),
    )

    assert response.status_code == 201
    assert response.json()["approval_status"] == "pending_approval"


def test_player_cannot_create_game(client, make_user, auth_headers):
    player = make_user("just_a_player", developer=False)

    response = client.post(
        "/games/",
        json={"title": "New Game", "platform": "PC"},
        headers=auth_headers(player),
    )

    assert response.status_code == 403


def test_pending_game_is_hidden_from_other_users(client, make_user, make_game):
    dev = make_user("aurora", developer=True)
    game = make_game(dev, approval_status="pending_approval")

    response = client.get(f"/games/{game.game_id}")

    assert response.status_code == 404