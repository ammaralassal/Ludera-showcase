def test_categories_are_genres_with_approved_games(client, make_user, make_game):
    dev = make_user("aurora", developer=True)
    make_game(dev, title="Hollow Signal", genre="Horror")
    make_game(dev, title="Chrono Blade", genre="RPG")
    make_game(dev, title="Pending Racer", genre="Racing", approval_status="pending_approval")
    make_game(dev, title="Untagged")

    response = client.get("/homepage")

    assert response.status_code == 200
    # Genre-list order, not alphabetical; pending and untagged games add nothing
    assert response.json()["categories"] == ["RPG", "Horror"]
