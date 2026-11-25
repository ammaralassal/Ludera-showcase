from models.clip_analytics import ClipClickThrough, ClipView
from models.clip_like import ClipLike
from models.clip_watch import ClipWatchEvent

SESSION_A = "session-aaaaaaaa"
SESSION_B = "session-bbbbbbbb"


def _view(client, clip, session_id, headers=None):
    return client.post(
        f"/videos/{clip.clip_id}/view",
        json={"session_id": session_id},
        headers=headers or {},
    )


def _click(client, clip, source="feed", headers=None):
    return client.post(
        f"/videos/{clip.clip_id}/click-through",
        json={"source": source},
        headers=headers or {},
    )


def _report(client, auth_headers, user):
    return client.get("/developer/analytics", headers=auth_headers(user))


# ─── Views ────────────────────────────────────────────────────────────────────


def test_view_counts_once_per_clip_per_session(client, db, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))

    first = _view(client, clip, SESSION_A)
    repeat = _view(client, clip, SESSION_A)
    other_session = _view(client, clip, SESSION_B)

    assert first.status_code == 201
    assert first.json() == {"clip_id": str(clip.clip_id), "counted": True}
    assert repeat.status_code == 201
    assert repeat.json()["counted"] is False
    assert other_session.json()["counted"] is True
    assert db.query(ClipView).filter(ClipView.clip_id == clip.clip_id).count() == 2


def test_signed_in_view_records_the_user(
    client, db, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    player = make_user("player")
    clip = make_clip(make_game(dev))

    response = _view(client, clip, SESSION_A, headers=auth_headers(player))

    assert response.status_code == 201
    assert db.query(ClipView).one().user_id == player.user_id


def test_view_rejects_bad_session_and_inactive_clip(client, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    clip = make_clip(game)
    deleted = make_clip(game, title="Gone", status="deleted")

    assert _view(client, clip, "short").status_code == 422
    assert _view(client, clip, "has spaces in it").status_code == 422
    assert _view(client, deleted, SESSION_A).status_code == 404
    missing = client.post(
        "/videos/00000000-0000-0000-0000-000000000000/view",
        json={"session_id": SESSION_A},
    )
    assert missing.status_code == 404


# ─── Click-throughs ───────────────────────────────────────────────────────────


def test_click_through_is_recorded_anonymously(client, db, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    clip = make_clip(game)

    response = _click(client, clip, source="homepage")

    assert response.status_code == 201
    assert response.json() == {
        "clip_id": str(clip.clip_id),
        "game_id": str(game.game_id),
        "source": "homepage",
    }
    event = db.query(ClipClickThrough).one()
    assert event.clip_id == clip.clip_id
    assert event.user_id is None
    assert event.source == "homepage"


def test_click_through_without_body_defaults_to_other(
    client, db, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    player = make_user("player")
    clip = make_clip(make_game(dev))

    response = client.post(
        f"/videos/{clip.clip_id}/click-through", headers=auth_headers(player)
    )

    assert response.status_code == 201
    event = db.query(ClipClickThrough).one()
    assert event.source == "other"
    assert event.user_id == player.user_id


def test_click_through_rejects_unknown_source_and_inactive_clip(
    client, db, make_user, make_game, make_clip
):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    clip = make_clip(game)
    pending = make_clip(game, title="Pending", status="pending_approval")

    assert _click(client, clip, source="spam").status_code == 422
    assert _click(client, pending).status_code == 404
    assert db.query(ClipClickThrough).count() == 0


# ─── Studio report ────────────────────────────────────────────────────────────


def test_report_counts_every_metric_per_clip(
    client, db, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    fan_a = make_user("fan_a")
    fan_b = make_user("fan_b")
    game = make_game(dev, title="Skyward")
    hit = make_clip(game, title="Boss fight")
    quiet = make_clip(game, title="Menu tour")

    # Three sessions view the hit, one replays it (not a new view).
    for session in (SESSION_A, SESSION_B, "session-cccccccc", SESSION_A):
        _view(client, hit, session)
    _view(client, quiet, SESSION_A)
    db.add_all([
        ClipLike(user_id=fan_a.user_id, clip_id=hit.clip_id),
        ClipLike(user_id=fan_b.user_id, clip_id=hit.clip_id),
        ClipWatchEvent(clip_id=hit.clip_id, watched_seconds=5),
        ClipWatchEvent(clip_id=hit.clip_id, watched_seconds=7.5),
        ClipWatchEvent(clip_id=quiet.clip_id, watched_seconds=2),
    ])
    db.commit()
    _click(client, hit, source="feed")
    _click(client, hit, source="modal")

    response = _report(client, auth_headers, dev)

    assert response.status_code == 200
    body = response.json()
    clips = {c["title"]: c for c in body["clips"]}
    assert [c["title"] for c in body["clips"]] == ["Boss fight", "Menu tour"]
    assert clips["Boss fight"]["views"] == 3
    assert clips["Boss fight"]["likes"] == 2
    assert clips["Boss fight"]["watch_seconds"] == 12.5
    assert clips["Boss fight"]["click_throughs"] == 2
    assert abs(clips["Boss fight"]["click_through_rate"] - 2 / 3) < 1e-9
    assert clips["Boss fight"]["game_title"] == "Skyward"
    assert clips["Menu tour"]["views"] == 1
    assert clips["Menu tour"]["likes"] == 0
    assert clips["Menu tour"]["watch_seconds"] == 2
    assert clips["Menu tour"]["click_throughs"] == 0
    assert clips["Menu tour"]["click_through_rate"] == 0
    assert body["totals"] == {
        "games": 1,
        "clips": 2,
        "views": 4,
        "likes": 2,
        "watch_seconds": 14.5,
        "click_throughs": 2,
        "click_through_rate": 0.5,
        "raised_cents": 0,
        "donations": 0,
        "donors": 0,
    }
    assert body["games"][0]["title"] == "Skyward"
    assert body["games"][0]["clips"] == 2
    assert body["games"][0]["views"] == 4
    assert body["games"][0]["click_throughs"] == 2


def test_zero_traffic_clips_and_games_report_zeros(
    client, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    with_clip = make_game(dev, title="Alpha")
    make_game(dev, title="Beta")  # no clips at all
    make_clip(with_clip, title="Silent")

    body = _report(client, auth_headers, dev).json()

    assert len(body["clips"]) == 1
    clip = body["clips"][0]
    assert (clip["views"], clip["likes"], clip["watch_seconds"], clip["click_throughs"]) == (
        0,
        0,
        0,
        0,
    )
    assert clip["click_through_rate"] is None
    assert [(g["title"], g["clips"], g["views"]) for g in body["games"]] == [
        ("Alpha", 1, 0),
        ("Beta", 0, 0),
    ]
    assert body["totals"]["views"] == 0
    assert body["totals"]["click_through_rate"] is None


def test_new_studio_gets_an_empty_report(client, make_user, auth_headers):
    dev = make_user("newcomer", developer=True)

    response = _report(client, auth_headers, dev)

    assert response.status_code == 200
    assert response.json() == {
        "totals": {
            "games": 0,
            "clips": 0,
            "views": 0,
            "likes": 0,
            "watch_seconds": 0,
            "click_throughs": 0,
            "click_through_rate": None,
            "raised_cents": 0,
            "donations": 0,
            "donors": 0,
        },
        "games": [],
        "clips": [],
        "recent_donations": [],
    }


def test_report_excludes_other_studios_clips(
    client, db, make_user, make_game, make_clip, auth_headers
):
    mine = make_user("aurora", developer=True)
    rival = make_user("rival", developer=True)
    my_clip = make_clip(make_game(mine, title="Mine"), title="My clip")
    rival_clip = make_clip(make_game(rival, title="Theirs"), title="Their clip")
    _view(client, my_clip, SESSION_A)
    for session in (SESSION_A, SESSION_B):
        _view(client, rival_clip, session)
    _click(client, rival_clip)
    db.add(ClipWatchEvent(clip_id=rival_clip.clip_id, watched_seconds=9))
    db.add(ClipLike(user_id=mine.user_id, clip_id=rival_clip.clip_id))
    db.commit()

    body = _report(client, auth_headers, mine).json()
    rival_body = _report(client, auth_headers, rival).json()

    assert [c["title"] for c in body["clips"]] == ["My clip"]
    assert [g["title"] for g in body["games"]] == ["Mine"]
    assert body["totals"]["views"] == 1
    assert body["totals"]["likes"] == 0
    assert body["totals"]["watch_seconds"] == 0
    assert body["totals"]["click_throughs"] == 0
    assert [c["title"] for c in rival_body["clips"]] == ["Their clip"]
    assert rival_body["totals"]["views"] == 2


def test_report_hides_deleted_and_uploading_clips(
    client, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)
    make_clip(game, title="Live")
    make_clip(game, title="In review", status="pending_approval")
    make_clip(game, title="Removed", status="deleted")
    make_clip(game, title="Half uploaded", status="uploading")

    body = _report(client, auth_headers, dev).json()

    assert sorted(c["title"] for c in body["clips"]) == ["In review", "Live"]
    assert body["totals"]["clips"] == 2


def test_player_is_rejected(client, make_user, auth_headers):
    player = make_user("player")

    response = _report(client, auth_headers, player)

    assert response.status_code == 403


def test_anonymous_caller_is_rejected(client):
    assert client.get("/developer/analytics").status_code == 401
    bad = client.get(
        "/developer/analytics", headers={"Authorization": "Bearer not-a-token"}
    )
    assert bad.status_code == 401


def test_report_ignores_a_developer_id_in_the_query(
    client, make_user, make_game, make_clip, auth_headers
):
    mine = make_user("aurora", developer=True)
    rival = make_user("rival", developer=True)
    make_clip(make_game(rival), title="Their clip")

    body = client.get(
        f"/developer/analytics?developer_id={rival.user_id}",
        headers=auth_headers(mine),
    ).json()

    assert body["clips"] == []
