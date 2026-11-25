"""Clip playback links never expire (CAP-64).

The API used to store a 7-day signed link in ``video_clips.playback_url`` at
upload time. Once it expired, the clip showed a broken player. Now every
response signs a new link from ``s3_key``.
"""

import io
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

from models.clip_like import ClipLike
from routers import videos as videos_router
from services import s3 as s3_service

def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


# What an old row holds: a link signed on Nov 4 that stopped working on Nov 11.
EXPIRED_LINK = (
    "https://storage.test.invalid/test-clips/clips/old/gameplay.mp4"
    "?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Date=20261104T120000Z&X-Amz-Expires=604800"
    "&X-Amz-Signature=deadbeef"
)


def _old_clip(make_clip, game, db, title="Old clip", status="active"):
    """A clip uploaded 30 days ago, whose stored link has long expired."""
    clip = make_clip(
        game,
        title=title,
        status=status,
        uploaded_at=_utcnow() - timedelta(days=30),
    )
    clip.playback_url = EXPIRED_LINK
    db.commit()
    db.refresh(clip)
    return clip


def _assert_fresh_link(url: str, clip) -> None:
    """The link points at the clip's own key and was signed just now."""
    assert url != EXPIRED_LINK
    parsed = urlparse(url)
    assert parsed.path.endswith(clip.s3_key)
    query = parse_qs(parsed.query)
    assert query["X-Amz-Expires"] == [str(s3_service.PRESIGNED_URL_EXPIRY)]
    signed_at = datetime.strptime(query["X-Amz-Date"][0], "%Y%m%dT%H%M%SZ")
    assert abs(_utcnow() - signed_at) < timedelta(minutes=2)


def test_feed_signs_a_fresh_link_for_a_clip_with_an_expired_stored_link(
    client, db, make_user, make_game, make_clip
):
    dev = make_user("aurora", developer=True)
    clip = _old_clip(make_clip, make_game(dev), db)

    response = client.get("/videos/feed")

    assert response.status_code == 200
    item = response.json()["items"][0]
    assert EXPIRED_LINK not in response.text
    _assert_fresh_link(item["playback_url"], clip)


def test_every_feed_filter_serves_a_fresh_link(client, db, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    game = make_game(dev, genre="Cozy")
    clip = _old_clip(make_clip, game, db)

    by_game = client.get("/videos/feed", params={"game_id": str(game.game_id)}).json()
    by_genre = client.get("/videos/feed", params={"genre": "Cozy"}).json()

    for body in (by_game, by_genre):
        assert EXPIRED_LINK not in str(body)
        _assert_fresh_link(body["items"][0]["playback_url"], clip)


def test_homepage_signs_a_fresh_link(client, db, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    clip = _old_clip(make_clip, make_game(dev), db)

    response = client.get("/homepage")

    assert response.status_code == 200
    assert EXPIRED_LINK not in response.text
    _assert_fresh_link(response.json()["trending_clips"][0]["playback_url"], clip)


def test_developer_clip_list_and_clip_detail_sign_a_fresh_link(
    client, db, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    clip = _old_clip(make_clip, make_game(dev), db)

    listed = client.get("/videos", headers=auth_headers(dev))
    detail = client.get(f"/videos/{clip.clip_id}", headers=auth_headers(dev))

    assert EXPIRED_LINK not in listed.text + detail.text
    _assert_fresh_link(listed.json()["items"][0]["playback_url"], clip)
    _assert_fresh_link(detail.json()["playback_url"], clip)


def test_liked_clips_sign_a_fresh_link(client, db, make_user, make_game, make_clip, auth_headers):
    dev = make_user("aurora", developer=True)
    gamer = make_user("gamer")
    clip = _old_clip(make_clip, make_game(dev), db)
    db.add(ClipLike(user_id=gamer.user_id, clip_id=clip.clip_id))
    db.commit()

    response = client.get("/me/likes", headers=auth_headers(gamer))

    assert response.status_code == 200
    assert EXPIRED_LINK not in response.text
    _assert_fresh_link(response.json()["items"][0]["playback_url"], clip)


def test_studio_analytics_signs_a_fresh_link(
    client, db, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    clip = _old_clip(make_clip, make_game(dev), db)

    response = client.get("/developer/analytics", headers=auth_headers(dev))

    assert response.status_code == 200
    assert EXPIRED_LINK not in response.text
    _assert_fresh_link(response.json()["clips"][0]["playback_url"], clip)


def test_admin_review_queue_signs_a_fresh_link(
    client, db, make_user, make_game, make_clip, auth_headers
):
    dev = make_user("aurora", developer=True)
    admin = make_user("root", admin=True)
    clip = _old_clip(make_clip, make_game(dev), db, status="pending_approval")

    response = client.get("/admin/clips/pending", headers=auth_headers(admin))

    assert response.status_code == 200
    assert EXPIRED_LINK not in response.text
    _assert_fresh_link(response.json()[0]["playback_url"], clip)


def test_serving_a_clip_does_not_rewrite_the_stored_column(client, db, make_user, make_game, make_clip):
    dev = make_user("aurora", developer=True)
    clip = _old_clip(make_clip, make_game(dev), db)

    url = client.get("/videos/feed").json()["items"][0]["playback_url"]

    assert urlparse(url).path.endswith(clip.s3_key)
    assert clip.playback_url == EXPIRED_LINK


def test_clip_outside_the_bucket_prefix_keeps_its_public_url(
    client, db, make_user, make_game, make_clip
):
    """Seed clips point at a public sample video, not at an object in the bucket."""
    dev = make_user("aurora", developer=True)
    clip = make_clip(make_game(dev))
    clip.s3_key = "seed/clip-0.mp4"
    clip.playback_url = "https://samples.example/big-buck-bunny.mp4"
    db.commit()

    item = client.get("/videos/feed").json()["items"][0]

    assert item["playback_url"] == "https://samples.example/big-buck-bunny.mp4"


def test_signing_failure_returns_an_empty_link_instead_of_failing_the_feed(
    client, db, make_user, make_game, make_clip, monkeypatch
):
    dev = make_user("aurora", developer=True)
    clip = _old_clip(make_clip, make_game(dev), db)

    def broken(_key):
        raise RuntimeError("S3_BUCKET_NAME environment variable is not set.")

    monkeypatch.setattr(s3_service, "presign_key", broken)

    response = client.get("/videos/feed")

    assert response.status_code == 200
    assert response.json()["items"][0]["playback_url"] == ""
    assert EXPIRED_LINK not in response.text
    assert response.json()["items"][0]["clip_id"] == str(clip.clip_id)


def test_upload_serves_a_signed_link_and_stores_no_link(
    client, db, make_user, make_game, auth_headers, monkeypatch
):
    dev = make_user("aurora", developer=True)
    game = make_game(dev)

    async def fake_validate(_file):
        return b"fake-mp4-bytes", 12.0

    uploaded_keys = []

    def fake_upload(file_obj, clip_id, content_length):
        key = s3_service.clip_s3_key(clip_id)
        uploaded_keys.append(key)
        return key

    monkeypatch.setattr(videos_router, "validate_clip", fake_validate)
    monkeypatch.setattr(s3_service, "upload_clip", fake_upload)

    response = client.post(
        "/videos/upload",
        headers=auth_headers(dev),
        data={"game_id": str(game.game_id), "title": "Fresh upload"},
        files={"file": ("clip.mp4", io.BytesIO(b"x"), "video/mp4")},
    )

    assert response.status_code == 201
    body = response.json()
    clip_id = uuid.UUID(body["clip_id"])
    assert urlparse(body["playback_url"]).path.endswith(uploaded_keys[0])
    assert "X-Amz-Signature" in body["playback_url"]

    from models.video_clip import VideoClip

    stored = db.query(VideoClip).filter(VideoClip.clip_id == clip_id).one()
    assert stored.s3_key == uploaded_keys[0]
    assert "X-Amz-Signature" not in stored.playback_url
