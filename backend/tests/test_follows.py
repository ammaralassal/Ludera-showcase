import uuid

import pytest


@pytest.fixture
def follow(client, auth_headers):
    def _follow(follower, target):
        return client.post(f"/follows/users/{target.user_id}", headers=auth_headers(follower))

    return _follow


@pytest.fixture
def is_following(client, auth_headers):
    def _is_following(follower, target):
        response = client.get(
            f"/follows/users/{target.user_id}/status", headers=auth_headers(follower)
        )
        return response.json()["is_following"]

    return _is_following


def test_user_can_follow_another_user(make_user, follow, is_following):
    alice = make_user("alice")
    bob = make_user("bob")

    response = follow(alice, bob)

    assert response.status_code == 200
    assert is_following(alice, bob) is True


def test_user_cannot_follow_themselves(make_user, follow):
    alice = make_user("alice")

    response = follow(alice, alice)

    assert response.status_code == 400


def test_following_a_user_that_does_not_exist_returns_404(client, make_user, auth_headers):
    alice = make_user("alice")

    response = client.post(f"/follows/users/{uuid.uuid4()}", headers=auth_headers(alice))

    assert response.status_code == 404


def test_user_can_unfollow(client, make_user, auth_headers, follow, is_following):
    alice = make_user("alice")
    bob = make_user("bob")
    follow(alice, bob)

    response = client.delete(f"/follows/users/{bob.user_id}", headers=auth_headers(alice))

    assert response.status_code == 200
    assert is_following(alice, bob) is False


def test_follower_and_following_counts(client, make_user, follow):
    alice = make_user("alice")
    bob = make_user("bob")
    carol = make_user("carol")
    follow(alice, bob)
    follow(carol, bob)
    follow(bob, alice)

    response = client.get(f"/follows/users/{bob.user_id}/count")

    assert response.status_code == 200
    assert response.json() == {"followers_count": 2, "following_count": 1}


def test_following_list_is_for_the_signed_in_user(client, make_user, auth_headers, follow):
    alice = make_user("alice")
    bob = make_user("bob")
    follow(alice, bob)

    response = client.get("/follows/users/following", headers=auth_headers(alice))

    assert [u["username"] for u in response.json()] == ["bob"]
