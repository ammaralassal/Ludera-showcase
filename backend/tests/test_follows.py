import uuid


def follow(client, follower, target):
    return client.post(
        f"/follows/users/{target.user_id}",
        params={"current_user_id": str(follower.user_id)},
    )


def is_following(client, follower, target):
    response = client.get(
        f"/follows/users/{target.user_id}/status",
        params={"current_user_id": str(follower.user_id)},
    )
    return response.json()["is_following"]


def test_user_can_follow_another_user(client, make_user):
    alice = make_user("alice")
    bob = make_user("bob")

    response = follow(client, alice, bob)

    assert response.status_code == 200
    assert is_following(client, alice, bob) is True


def test_user_cannot_follow_themselves(client, make_user):
    alice = make_user("alice")

    response = follow(client, alice, alice)

    assert response.status_code == 400


def test_following_a_user_that_does_not_exist_returns_404(client, make_user):
    alice = make_user("alice")

    response = client.post(
        f"/follows/users/{uuid.uuid4()}",
        params={"current_user_id": str(alice.user_id)},
    )

    assert response.status_code == 404


def test_user_can_unfollow(client, make_user):
    alice = make_user("alice")
    bob = make_user("bob")
    follow(client, alice, bob)

    response = client.delete(
        f"/follows/users/{bob.user_id}",
        params={"current_user_id": str(alice.user_id)},
    )

    assert response.status_code == 200
    assert is_following(client, alice, bob) is False


def test_follower_and_following_counts(client, make_user):
    alice = make_user("alice")
    bob = make_user("bob")
    carol = make_user("carol")
    follow(client, alice, bob)
    follow(client, carol, bob)
    follow(client, bob, alice)

    response = client.get(f"/follows/users/{bob.user_id}/count")

    assert response.status_code == 200
    assert response.json() == {"followers_count": 2, "following_count": 1}