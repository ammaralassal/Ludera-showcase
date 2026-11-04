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
        json={"title": "New Game", "platform": "PC", "genre": "Puzzle"},
        headers=auth_headers(dev),
    )

    assert response.status_code == 201
    assert response.json()["approval_status"] == "pending_approval"
    assert response.json()["genre"] == "Puzzle"


def test_creating_a_game_requires_a_known_genre(client, make_user, auth_headers):
    dev = make_user("aurora", developer=True)

    missing = client.post(
        "/games/", json={"title": "New Game", "platform": "PC"}, headers=auth_headers(dev)
    )
    unknown = client.post(
        "/games/",
        json={"title": "New Game", "platform": "PC", "genre": "Sports"},
        headers=auth_headers(dev),
    )

    assert missing.status_code == 422
    assert unknown.status_code == 422


def test_search_games_by_genre(client, make_user, make_game):
    dev = make_user("aurora", developer=True)
    make_game(dev, title="Hollow Signal", genre="Horror")
    make_game(dev, title="Greenhouse", genre="Cozy")
    make_game(dev, title="Untagged")

    response = client.get("/games/search", params={"genre": "Horror"})

    assert response.status_code == 200
    assert [(g["title"], g["genre"]) for g in response.json()] == [("Hollow Signal", "Horror")]


def test_search_combines_genre_with_title(client, make_user, make_game):
    dev = make_user("aurora", developer=True)
    make_game(dev, title="Space Horror", genre="Horror")
    make_game(dev, title="Space Farm", genre="Cozy")

    response = client.get("/games/search", params={"q": "space", "genre": "Cozy"})

    assert [g["title"] for g in response.json()] == ["Space Farm"]


def test_game_detail_includes_genre(client, make_user, make_game):
    dev = make_user("aurora", developer=True)
    game = make_game(dev, genre="Racing")

    response = client.get(f"/games/{game.game_id}")

    assert response.json()["genre"] == "Racing"


def test_player_cannot_create_game(client, make_user, auth_headers):
    player = make_user("just_a_player", developer=False)

    response = client.post(
        "/games/",
        json={"title": "New Game", "platform": "PC", "genre": "Puzzle"},
        headers=auth_headers(player),
    )

    assert response.status_code == 403


def test_pending_game_is_hidden_from_other_users(client, make_user, make_game):
    dev = make_user("aurora", developer=True)
    game = make_game(dev, approval_status="pending_approval")

    response = client.get(f"/games/{game.game_id}")

    assert response.status_code == 404

def test_demo_url_must_be_a_web_link(client, make_user, auth_headers):
    dev = make_user("aurora", developer=True)

    def create(demo_url):
        return client.post(
            "/games/",
            json={"title": "New Game", "platform": "Web", "genre": "Puzzle", "demo_url": demo_url},
            headers=auth_headers(dev),
        )

    assert create("javascript:alert(1)").status_code == 422
    assert create("/demos/neon-drift/index.html").status_code == 422
    assert create("https://itch.io/embed-upload/123").json()["demo_url"] == (
        "https://itch.io/embed-upload/123"
    )
    assert create("  ").json()["demo_url"] is None
