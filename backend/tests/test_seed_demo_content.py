"""
Tests for the CAP-70 demo content seed (seed_demo_content.py): it adds the
content once, never duplicates it, and never overwrites what people changed.
"""

from datetime import datetime, timedelta, timezone

import pytest

from models.comment import Comment
from models.developer_profile import DeveloperProfile
from models.follows import UserFollowsUser
from models.notification import Notification
from models.post import Post
from models.user import User
from models.user_profile import UserProfile
from models.video_clip import VideoClip
from schemas.post import PostCreate
from schemas.user_profile import UserProfileUpdate
from seed import (
    LEGACY_STUDIO_AVATARS,
    LEGACY_STUDIO_BIOS,
    SEED_PASSWORD,
    seed_demo_viewer,
    seed_homepage_data,
)
from seed_demo_content import (
    COMMENTS,
    DEMO_VIEWER_PROFILE,
    FOLLOWS,
    PLAYERS,
    POSTS,
    seed_demo_content,
    seed_id,
)


@pytest.fixture
def base_seed(db):
    """What startup creates before the demo content: studios, games, clips, demo_player."""
    seed_homepage_data(db)
    seed_demo_viewer(db)


def user(db, username):
    return db.query(User).filter(User.username == username).one()


def as_utc(value):
    """Some tables store UTC without a zone."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def counts(db):
    return {
        "users": db.query(User).count(),
        "profiles": db.query(UserProfile).count(),
        "posts": db.query(Post).count(),
        "comments": db.query(Comment).count(),
        "follows": db.query(UserFollowsUser).count(),
        "notifications": db.query(Notification).count(),
    }


# ---------------------------------------------------------------------------
# What it creates
# ---------------------------------------------------------------------------

def test_creates_players_posts_follows_and_comments(db, base_seed):
    before = counts(db)

    seed_demo_content(db)

    after = counts(db)
    assert after["users"] - before["users"] == len(PLAYERS)
    assert after["profiles"] - before["profiles"] == len(PLAYERS) + 1  # + demo_player
    assert after["posts"] == len(POSTS)
    assert after["comments"] == len(COMMENTS)
    assert after["follows"] - before["follows"] == len(FOLLOWS)


def test_every_studio_has_two_or_three_posts(db, base_seed):
    seed_demo_content(db)

    for username in LEGACY_STUDIO_BIOS:
        studio = user(db, username)
        posts = db.query(Post).filter(Post.developer_id == studio.user_id).count()
        assert 2 <= posts <= 3, username


def test_content_is_dated_in_the_past(db, base_seed):
    now = datetime.now(timezone.utc)

    seed_demo_content(db, now=now)

    post_dates = [as_utc(p.created_at) for p in db.query(Post)]
    assert all(d < now for d in post_dates)
    # Spread over weeks, not all "just now".
    assert max(post_dates) - min(post_dates) > timedelta(days=14)


def test_players_can_sign_in(client, db, base_seed):
    seed_demo_content(db)

    for player in PLAYERS:
        response = client.post(
            "/auth/login", json={"email": player.email, "password": SEED_PASSWORD}
        )
        assert response.status_code == 200, player.username


def test_comments_appear_on_their_post_and_clip(client, db, base_seed):
    seed_demo_content(db)

    post_comments = [c for c in COMMENTS if c.post]
    clip_comments = [c for c in COMMENTS if c.clip]
    assert db.query(Comment).filter(Comment.post_id.isnot(None)).count() == len(post_comments)
    assert db.query(Comment).filter(Comment.clip_id.isnot(None)).count() == len(clip_comments)

    clip = db.query(VideoClip).filter(VideoClip.title == clip_comments[0].clip).one()
    response = client.get(f"/videos/{clip.clip_id}/comments")
    assert response.status_code == 200
    assert clip_comments[0].body in [c["body"] for c in response.json()["items"]]


def test_every_post_gets_at_least_one_comment(db, base_seed):
    seed_demo_content(db)

    for post in db.query(Post):
        assert db.query(Comment).filter(Comment.post_id == post.post_id).count() >= 1


def test_comments_come_after_their_post_and_clip(db, base_seed):
    seed_demo_content(db)

    for comment in db.query(Comment):
        target = db.get(Post, comment.post_id) if comment.post_id else db.get(VideoClip, comment.clip_id)
        posted = target.created_at if comment.post_id else target.uploaded_at
        assert as_utc(comment.created_at) >= as_utc(posted), comment.body


# ---------------------------------------------------------------------------
# Images
# ---------------------------------------------------------------------------

def test_posts_have_photos_the_app_would_accept(client, db, base_seed):
    seed_demo_content(db)

    with_photo = [p for p in POSTS if p.image_url]
    assert len(with_photo) >= len(POSTS) // 2
    for seed in with_photo:
        post = db.get(Post, seed_id(f"post:{seed.key}"))
        assert post.media_type == "image"
        # The same rule as a studio adding a photo in the app.
        assert PostCreate(body=post.body, media_url=post.media_url).media_url == seed.image_url

    response = client.get(f"/posts/{seed_id(f'post:{with_photo[0].key}')}")
    assert response.status_code == 200
    assert response.json()["media_url"] == with_photo[0].image_url


def test_every_seed_account_has_an_avatar(client, db, base_seed):
    seed_demo_content(db)

    usernames = [*LEGACY_STUDIO_BIOS, *(p.username for p in PLAYERS), "demo_player"]
    for username in usernames:
        response = client.get(f"/user-profiles/{username}")
        assert response.status_code == 200, username
        avatar = response.json()["avatar_url"]
        assert avatar and avatar not in LEGACY_STUDIO_AVATARS.values(), username
        # The same rule as someone setting an avatar in the app.
        assert UserProfileUpdate(display_name=username, avatar_url=avatar).avatar_url == avatar


def test_demo_player_gets_a_profile(db, base_seed):
    seed_demo_content(db)

    profile = db.get(UserProfile, user(db, "demo_player").user_id)
    assert profile.display_name == DEMO_VIEWER_PROFILE["display_name"]


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------

def test_follows_and_comments_notify_like_the_app(db, base_seed):
    seed_demo_content(db)

    aurora = user(db, "aurora_studio")
    notices = db.query(Notification).filter(Notification.recipient_id == aurora.user_id).all()
    follows_aurora = [f for f in FOLLOWS if f.followed == "aurora_studio"]
    aurora_clips = {
        c.title for c in db.query(VideoClip).filter(VideoClip.developer_id == aurora.user_id)
    }
    comments_by_others = [
        c for c in COMMENTS
        if c.author != "aurora_studio"
        and ((c.post or "").startswith("aurora/") or c.clip in aurora_clips)
    ]
    assert sum(n.type == "follow" for n in notices) == len(follows_aurora)
    assert sum(n.type == "comment" for n in notices) == len(comments_by_others)


def test_demo_player_bell_is_not_empty(db, base_seed):
    seed_demo_content(db)

    viewer = user(db, "demo_player")
    assert db.query(Notification).filter(Notification.recipient_id == viewer.user_id).count() >= 1


def test_studio_comment_on_its_own_post_does_not_notify_it(db, base_seed):
    seed_demo_content(db)

    aurora = user(db, "aurora_studio")
    assert (
        db.query(Notification)
        .filter(Notification.recipient_id == aurora.user_id, Notification.actor_id == aurora.user_id)
        .count()
        == 0
    )


def test_demo_player_follows_are_unchanged(db, base_seed):
    viewer = user(db, "demo_player")
    before = {f.followed_id for f in db.query(UserFollowsUser).filter_by(follower_id=viewer.user_id)}

    seed_demo_content(db)

    after = {f.followed_id for f in db.query(UserFollowsUser).filter_by(follower_id=viewer.user_id)}
    assert after == before


# ---------------------------------------------------------------------------
# Safe to run again
# ---------------------------------------------------------------------------

def test_running_twice_changes_nothing(db, base_seed):
    seed_demo_content(db)
    first = counts(db)

    seed_demo_content(db)

    assert counts(db) == first


def test_a_deleted_seed_post_comes_back(db, base_seed):
    seed_demo_content(db)
    post = db.query(Post).first()
    post_id = post.post_id
    db.delete(post)
    db.commit()

    seed_demo_content(db)

    assert db.get(Post, post_id) is not None


# ---------------------------------------------------------------------------
# Never overwrites people's data
# ---------------------------------------------------------------------------

def test_replaces_old_placeholder_bios_and_avatars(db):
    seed_homepage_data(db)
    # A database seeded before CAP-70 still has the old bios and avatars.
    for username, old_bio in LEGACY_STUDIO_BIOS.items():
        profile = db.query(DeveloperProfile).filter_by(user_id=user(db, username).user_id).one()
        profile.bio = old_bio
        profile.avatar_url = LEGACY_STUDIO_AVATARS[username]
    db.commit()

    seed_demo_content(db)

    for username, old_bio in LEGACY_STUDIO_BIOS.items():
        profile = db.query(DeveloperProfile).filter_by(user_id=user(db, username).user_id).one()
        db.refresh(profile)
        assert profile.bio and profile.bio != old_bio, username
        assert profile.avatar_url and profile.avatar_url != LEGACY_STUDIO_AVATARS[username], username


def test_keeps_an_avatar_changed_in_the_app(db, base_seed):
    profile = db.query(DeveloperProfile).filter_by(user_id=user(db, "pixel_forge").user_id).one()
    profile.avatar_url = "https://example.com/our-logo.png"
    db.commit()

    seed_demo_content(db)

    db.refresh(profile)
    assert profile.avatar_url == "https://example.com/our-logo.png"


def test_adds_photos_to_seed_posts_created_without_them(db, base_seed):
    seed_demo_content(db)
    posts = [db.get(Post, seed_id(f"post:{p.key}")) for p in POSTS if p.image_url]
    for post in posts:
        post.media_url = post.media_type = None
    posts[1].body = "Edited by the studio."
    db.commit()

    seed_demo_content(db)

    db.refresh(posts[0]), db.refresh(posts[1])
    assert posts[0].media_url is not None
    assert posts[1].media_url is None  # edited in the app, so left alone


def test_keeps_a_bio_edited_in_the_app(db, base_seed):
    aurora = user(db, "aurora_studio")
    profile = db.query(DeveloperProfile).filter_by(user_id=aurora.user_id).one()
    profile.bio = "Our own words."
    db.commit()

    seed_demo_content(db)

    db.refresh(profile)
    assert profile.bio == "Our own words."


def test_keeps_an_edited_player_profile(db, base_seed):
    seed_demo_content(db)
    mira = user(db, "mira_plays")
    profile = db.get(UserProfile, mira.user_id)
    profile.display_name = "Mira K."
    db.commit()

    seed_demo_content(db)

    db.refresh(profile)
    assert profile.display_name == "Mira K."


def test_skips_a_player_whose_username_belongs_to_someone_else(db, base_seed, make_user):
    stranger = make_user("mira_plays")  # same username, different email

    seed_demo_content(db)

    assert db.query(Comment).filter(Comment.author_id == stranger.user_id).count() == 0
    assert db.query(UserFollowsUser).filter_by(follower_id=stranger.user_id).count() == 0
    assert db.get(UserProfile, stranger.user_id) is None


def test_skips_comments_on_a_missing_clip(db, base_seed):
    clip_title = next(c.clip for c in COMMENTS if c.clip)
    db.query(VideoClip).filter(VideoClip.title == clip_title).delete()
    db.commit()

    seed_demo_content(db)

    assert db.query(Comment).count() == len(COMMENTS) - sum(c.clip == clip_title for c in COMMENTS)


def test_does_nothing_without_the_seed_studios(db):
    seed_demo_content(db)

    assert db.query(Post).count() == 0
    assert db.query(Comment).count() == 0
