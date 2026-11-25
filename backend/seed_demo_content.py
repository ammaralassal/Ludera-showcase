"""
Demo content for the shared database (CAP-70): studio bios and avatars, player
accounts, dev-log posts with photos, follows and comments, so the demo doesn't
look empty.

Runs on every API startup, after seed.py. Safe to run again and again:

- Studio bios and avatars are replaced only while they still hold the
  pre-CAP-70 values, so edits made in the app are kept.
- Player accounts are created only if their username is free. An existing
  account with the same username but another email belongs to a real person,
  so that player is skipped and nothing is written as them.
- A seed account's profile is created only if it has none. An avatar is added
  to an existing one only while the profile is still exactly as seeded.
- Posts and comments have fixed ids (uuid5 of a short key), so a second run
  finds them and skips them. A seeded post or comment that someone deletes
  comes back on the next startup. A photo is added to an existing seeded post
  only while its text is unchanged and it has no media.
- Follows and comments notify people through services/notifications.py, the
  same as in the app, but only when the follow or comment is new.
- Anything whose studio, player or clip is missing is skipped.

Dates are relative to the first run (e.g. "9 days ago"), so the demo reads
like a live site. A clip comment is never dated before its clip. Clips, games
and passwords of existing accounts are not touched.

Images are absolute URLs, like everything people add in the app. Avatars come
from DiceBear; post photos come from Wikimedia Commons. Authors and licences
are listed in docs/demo-credits.md.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from core.security import hash_password
from models.comment import Comment
from models.developer_profile import DeveloperProfile
from models.follows import UserFollowsUser
from models.post import POST_MEDIA_IMAGE, Post
from models.user import User
from models.user_profile import UserProfile
from models.user_roles import UserRole
from models.video_clip import CLIP_STATUS_ACTIVE, VideoClip
from seed import (
    _DEMO_VIEWER,
    _PROFILES,
    _USERS,
    LEGACY_STUDIO_AVATARS,
    LEGACY_STUDIO_BIOS,
    PLAYER_ROLE_ID,
    SEED_PASSWORD,
)
from services.notifications import clip_link, notify_comment, notify_follow, post_link

# Fixed namespace for uuid5 ids. Never change it: existing rows would no
# longer be recognised and every post and comment would be created again.
_ID_NAMESPACE = uuid.UUID("6c1f6f0e-6b8a-4f57-9d33-2b8e6f0a7c70")


def seed_id(key: str) -> uuid.UUID:
    """Stable id for one piece of seeded content, e.g. "post:aurora/devlog-1"."""
    return uuid.uuid5(_ID_NAMESPACE, key)


def person_avatar(seed: str, background: str) -> str:
    """A DiceBear "Notionists" illustration (CC0), fixed by its seed."""
    return f"https://api.dicebear.com/9.x/notionists/svg?seed={seed}&backgroundColor={background}"


def commons_photo(path: str) -> str:
    """A 1280px-wide Wikimedia Commons thumbnail. `path` is "x/xy/File_name.jpg"."""
    name = path.rsplit("/", 1)[1]
    return f"https://thumb.wikimedia.org/wikipedia/commons/thumb/{path}/1280px-{name}"


# ── Content ──────────────────────────────────────────────────────────────────

@dataclass(frozen=True)
class SeedPlayer:
    username: str
    email: str
    display_name: str
    bio: str
    avatar_url: str


@dataclass(frozen=True)
class SeedPost:
    key: str
    studio: str
    days_ago: float
    body: str
    image_url: str | None = None


@dataclass(frozen=True)
class SeedComment:
    key: str
    author: str
    days_ago: float
    body: str
    post: str | None = None  # SeedPost.key
    clip: str | None = None  # clip title


@dataclass(frozen=True)
class SeedFollow:
    follower: str
    followed: str
    days_ago: float


PLAYERS = [
    SeedPlayer(
        username="mira_plays",
        email="mira@ludera.dev",
        display_name="Mira",
        bio="Cozy games, puzzle games, and anything with a good soundtrack.",
        avatar_url=person_avatar("mira_plays", "fde68a"),
    ),
    SeedPlayer(
        username="tobi_k",
        email="tobi@ludera.dev",
        display_name="Tobi",
        bio="Action games and speedruns. Always looking for a tight combat system.",
        avatar_url=person_avatar("tobi_k", "bfdbfe"),
    ),
    SeedPlayer(
        username="jun_indie",
        email="jun@ludera.dev",
        display_name="Jun",
        bio="Playtesting indie demos and writing down everything I notice.",
        avatar_url=person_avatar("jun_indie", "bbf7d0"),
    ),
]

# demo_player is created by seed.py without a profile; this gives it a face.
DEMO_VIEWER_PROFILE = {
    "display_name": "Demo Player",
    "bio": "The shared visitor account. Follow studios, comment, and look around.",
    "avatar_url": person_avatar("demo_player", "e9d5ff"),
}

POSTS = [
    # Aurora Studio: Starfall Valley, Tide Keeper
    SeedPost(
        key="aurora/devlog-1",
        studio="aurora_studio",
        days_ago=20,
        body=(
            "Starfall Valley devlog #12: we rebuilt the constellation puzzles from "
            "scratch. Playtesters kept solving them by trial and error, so every "
            "puzzle now shows a faint trail of the stars you've already linked, and "
            "a wrong link fades out instead of resetting the board. It's harder to "
            "brute-force and much nicer to actually solve."
        ),
        image_url=commons_photo(
            "b/b9/Copper_Breaks_State_Park_with_the_Milky_Way_Galaxy.jpg"
        ),
    ),
    SeedPost(
        key="aurora/devlog-2",
        studio="aurora_studio",
        days_ago=9,
        body=(
            "Tide Keeper 1.2 is out. Storm nights now build up over three in-game "
            "days instead of arriving all at once, so you can watch the weather turn "
            "and plan your repairs. We also fixed the bug that drained your lantern "
            "oil while the game was paused."
        ),
        image_url=commons_photo(
            "d/d5/2013-12-06_Orkan_Xaver_in_Warnem%C3%BCnde_12.jpg"
        ),
    ),
    SeedPost(
        key="aurora/devlog-3",
        studio="aurora_studio",
        days_ago=2,
        body=(
            "Looking for a few playtesters for the new cave area in Starfall Valley. "
            "It's about 40 minutes of content with two new puzzle types. Leave a "
            "comment if you'd like a build this Friday."
        ),
        image_url=commons_photo(
            "3/33/140823_M%C3%A4rchendom_Saalfelder_Feengrotten.jpg"
        ),
    ),
    # Pixel Forge: Chrono Blade, Neon Drift
    SeedPost(
        key="pixel/devlog-1",
        studio="pixel_forge",
        days_ago=15,
        body=(
            "Chrono Blade combat note: rewinding time used to reset your combo "
            "counter, which made rewinding feel like a punishment. As of this week "
            "the counter rewinds with you, so you can undo a mistake mid-combo and "
            "keep going. Boss fights feel completely different now."
        ),
    ),
    SeedPost(
        key="pixel/devlog-2",
        studio="pixel_forge",
        days_ago=5,
        body=(
            "New track in the Neon Drift web demo: Harbor Loop, a tight night course "
            "through the docks with two long drift corners. We also retuned drift "
            "scoring, so a quick tap on the brake no longer breaks your chain."
        ),
        image_url=commons_photo("f/f6/13-08-hongkong-Ralf-16.jpg"),
    ),
    # Neon Games: Circuit Breaker, Glyph Quest
    SeedPost(
        key="neon/devlog-1",
        studio="neon_games",
        days_ago=18,
        body=(
            "How glyph combos work in Glyph Quest: every glyph you learn has a shape "
            "and an element. Draw two glyphs that share an edge and their elements "
            "combine, so fire plus wind becomes a gust that spreads the flames. "
            "There are 14 glyphs in the current build, and the water set is next."
        ),
        image_url=commons_photo("4/46/Khavtsgait_Petroglyphs_23.jpg"),
    ),
    SeedPost(
        key="neon/devlog-2",
        studio="neon_games",
        days_ago=6,
        body=(
            "Circuit Breaker patch: six new grid levels in the Firewall chapter, plus "
            "an optional hint system. A hint shows which node to look at, never the "
            "full solution, and you can turn hints off in settings."
        ),
        image_url=commons_photo(
            "3/35/AUOptronics_Timing_Controller_%28t-con%29_board_t370hw02_V402.jpg"
        ),
    ),
    # Ember Works: Hollow Signal, Greenhouse
    SeedPost(
        key="ember/devlog-1",
        studio="ember_works",
        days_ago=21,
        body=(
            "Sound diary for Hollow Signal: most of the radio static in the game is "
            "real. We spent an afternoon recording an old shortwave receiver between "
            "stations and layered the takes. The voice in the first transmission is "
            "our composer, slowed down and played through the same radio."
        ),
        image_url=commons_photo("a/ad/2017_Odbiornik_radiowy_%C5%9Awiatowid.jpg"),
    ),
    SeedPost(
        key="ember/devlog-2",
        studio="ember_works",
        days_ago=11,
        body=(
            "Greenhouse update: watering is no longer one button per plant. You now "
            "lay out hoses and sprinklers, and plants near the glass dry out faster "
            "on sunny days. We also added 12 new plants, including a moonflower that "
            "only opens at night."
        ),
        image_url=commons_photo("b/b1/Small_greenhouse_with_grapevines_escaping.jpg"),
    ),
    SeedPost(
        key="ember/devlog-3",
        studio="ember_works",
        days_ago=1,
        body=(
            "We're streaming Hollow Signal development this Friday: a blockout of the "
            "station's lower decks and a first look at the new signal-tracing tool. "
            "Come say hi and tell us what scared you in the demo."
        ),
    ),
]

FOLLOWS = [
    SeedFollow("mira_plays", "aurora_studio", 22),
    SeedFollow("mira_plays", "ember_works", 21),
    SeedFollow("mira_plays", "neon_games", 19),
    SeedFollow("tobi_k", "pixel_forge", 16),
    SeedFollow("tobi_k", "neon_games", 7),
    SeedFollow("jun_indie", "ember_works", 12),
    SeedFollow("jun_indie", "aurora_studio", 3),
    SeedFollow("jun_indie", "pixel_forge", 5),
    SeedFollow("aurora_studio", "ember_works", 25),
    SeedFollow("ember_works", "aurora_studio", 24),
    # So the visitor account's notification bell isn't empty. demo_player's
    # own follows are left alone: the feed ranking demo depends on them.
    SeedFollow("mira_plays", _DEMO_VIEWER["username"], 4),
]

# Each comment is dated after its post (and after the comment it answers).
COMMENTS = [
    # Aurora Studio
    SeedComment(
        key="aurora/devlog-1/mira",
        author="mira_plays",
        post="aurora/devlog-1",
        days_ago=19.5,
        body=(
            "The faint trail is such a good idea. I gave up on the old puzzles "
            "because I couldn't remember what I'd already tried."
        ),
    ),
    SeedComment(
        key="aurora/devlog-1/aurora",
        author="aurora_studio",
        post="aurora/devlog-1",
        days_ago=19,
        body="Thanks Mira! Feedback like that is exactly what started the rework.",
    ),
    SeedComment(
        key="aurora/devlog-1/tobi",
        author="tobi_k",
        post="aurora/devlog-1",
        days_ago=18,
        body="Does the trail stay if I leave a puzzle and come back to it later?",
    ),
    SeedComment(
        key="aurora/devlog-1/aurora-2",
        author="aurora_studio",
        post="aurora/devlog-1",
        days_ago=17.5,
        body="It does! The trail is saved with your game, so you can pick up where you left off.",
    ),
    SeedComment(
        key="aurora/devlog-2/ember",
        author="ember_works",
        post="aurora/devlog-2",
        days_ago=8,
        body="Storms building up over days is a lovely touch. Congrats on 1.2!",
    ),
    SeedComment(
        key="aurora/devlog-2/mira",
        author="mira_plays",
        post="aurora/devlog-2",
        days_ago=7.5,
        body="Finally! My lantern kept running dry every time I paused to make tea.",
    ),
    SeedComment(
        key="aurora/devlog-3/jun",
        author="jun_indie",
        post="aurora/devlog-3",
        days_ago=1.5,
        body="I'd love to try the cave build. Happy to send notes on the new puzzles.",
    ),
    SeedComment(
        key="aurora/devlog-3/aurora",
        author="aurora_studio",
        post="aurora/devlog-3",
        days_ago=1.2,
        body="Great, Jun! We'll send you a build on Friday.",
    ),
    SeedComment(
        key="aurora/devlog-3/mira",
        author="mira_plays",
        post="aurora/devlog-3",
        days_ago=1,
        body="Count me in too if there's still room. That cave looks gorgeous.",
    ),
    # Pixel Forge
    SeedComment(
        key="pixel/devlog-1/tobi",
        author="tobi_k",
        post="pixel/devlog-1",
        days_ago=14,
        body=(
            "Keeping the combo through a rewind sounds great. Does it also work "
            "during boss phase transitions?"
        ),
    ),
    SeedComment(
        key="pixel/devlog-1/pixel",
        author="pixel_forge",
        post="pixel/devlog-1",
        days_ago=13.5,
        body="It does. Your combo carries into the next phase, so you can rewind right into it.",
    ),
    SeedComment(
        key="pixel/devlog-2/jun",
        author="jun_indie",
        post="pixel/devlog-2",
        days_ago=4,
        body="Harbor Loop is my favorite track now. That second corner is brutal in the best way.",
    ),
    SeedComment(
        key="pixel/devlog-2/tobi",
        author="tobi_k",
        post="pixel/devlog-2",
        days_ago=3,
        body="Just got a 42-drift chain on Harbor Loop. Beat that.",
    ),
    SeedComment(
        key="pixel/devlog-2/pixel",
        author="pixel_forge",
        post="pixel/devlog-2",
        days_ago=2.5,
        body="42 is higher than anyone on our team. We're impressed, Tobi.",
    ),
    # Neon Games
    SeedComment(
        key="neon/devlog-1/mira",
        author="mira_plays",
        post="neon/devlog-1",
        days_ago=17,
        body="Fire plus wind spreading the flames is so cool. Can't wait to see what water does.",
    ),
    SeedComment(
        key="neon/devlog-1/jun",
        author="jun_indie",
        post="neon/devlog-1",
        days_ago=16,
        body="Can you combine three glyphs, or only two?",
    ),
    SeedComment(
        key="neon/devlog-1/neon",
        author="neon_games",
        post="neon/devlog-1",
        days_ago=15.5,
        body="Only two for now. Three-glyph combos are planned for the water set.",
    ),
    SeedComment(
        key="neon/devlog-2/tobi",
        author="tobi_k",
        post="neon/devlog-2",
        days_ago=5,
        body="Thank you for making hints optional. One of the Firewall levels had me stuck for an hour.",
    ),
    SeedComment(
        key="neon/devlog-2/neon",
        author="neon_games",
        post="neon/devlog-2",
        days_ago=4.5,
        body="Which one was it? We're still tuning the difficulty, so that really helps.",
    ),
    SeedComment(
        key="neon/devlog-2/tobi-2",
        author="tobi_k",
        post="neon/devlog-2",
        days_ago=4,
        body="Firewall 4, the one with the rotating nodes.",
    ),
    # Ember Works
    SeedComment(
        key="ember/devlog-1/mira",
        author="mira_plays",
        post="ember/devlog-1",
        days_ago=20,
        body="Knowing the static is real makes it even creepier.",
    ),
    SeedComment(
        key="ember/devlog-1/jun",
        author="jun_indie",
        post="ember/devlog-1",
        days_ago=19,
        body="Recording a real radio is such a nice detail. Would you ever share the raw recordings?",
    ),
    SeedComment(
        key="ember/devlog-2/jun",
        author="jun_indie",
        post="ember/devlog-2",
        days_ago=10,
        body="A moonflower that only opens at night? I'm staying up for that.",
    ),
    SeedComment(
        key="ember/devlog-2/ember",
        author="ember_works",
        post="ember/devlog-2",
        days_ago=9.5,
        body="It's our favorite plant too. Water it before sunset or it stays closed.",
    ),
    SeedComment(
        key="ember/devlog-2/mira",
        author="mira_plays",
        post="ember/devlog-2",
        days_ago=9,
        body="Laying out hoses sounds so satisfying. Greenhouse just went on my wishlist.",
    ),
    SeedComment(
        key="ember/devlog-3/aurora",
        author="aurora_studio",
        post="ember/devlog-3",
        days_ago=0.8,
        body="We'll be there! The Hollow Signal demo still gives us chills.",
    ),
    SeedComment(
        key="ember/devlog-3/tobi",
        author="tobi_k",
        post="ember/devlog-3",
        days_ago=0.5,
        body="What time is the stream?",
    ),
    SeedComment(
        key="ember/devlog-3/ember",
        author="ember_works",
        post="ember/devlog-3",
        days_ago=0.4,
        body="6 pm UTC on Friday. See you there!",
    ),
    # Clips
    SeedComment(
        key="clip/chrono-blade-boss/tobi",
        author="tobi_k",
        clip="Chrono Blade — Boss Fight",
        days_ago=12,
        body="The parry timing in this fight looks really tight.",
    ),
    SeedComment(
        key="clip/greenhouse-tour/mira",
        author="mira_plays",
        clip="Greenhouse — Garden Tour",
        days_ago=7,
        body="This is the coziest thing I've seen all week.",
    ),
    SeedComment(
        key="clip/hollow-signal-opening/jun",
        author="jun_indie",
        clip="Hollow Signal — Opening Scene",
        days_ago=6,
        body="Watched this with the lights off. Bad idea.",
    ),
    SeedComment(
        key="clip/starfall-cave/mira",
        author="mira_plays",
        clip="Starfall Valley — Cave Exploration",
        days_ago=3,
        body="The light on those cave walls is beautiful.",
    ),
    SeedComment(
        key="clip/neon-drift-escape/tobi",
        author="tobi_k",
        clip="Neon Drift — City Escape",
        days_ago=2,
        body="The sense of speed in this one is unreal.",
    ),
    SeedComment(
        key="clip/circuit-breaker-showcase/jun",
        author="jun_indie",
        clip="Circuit Breaker — Puzzle Showcase",
        days_ago=8,
        body="Love how each solved grid lights up. Very satisfying.",
    ),
]


# ── Seeding ──────────────────────────────────────────────────────────────────

def seed_demo_content(db: Session, now: datetime | None = None) -> None:
    """Add the CAP-70 demo content that is missing. See the module docstring."""
    now = now or datetime.now(timezone.utc)

    def at(days_ago: float) -> datetime:
        return now - timedelta(days=days_ago)

    studios = {
        user.username: user
        for user in db.query(User).filter(User.username.in_([u["username"] for u in _USERS]))
    }
    people = dict(studios)
    people.update(_ensure_players(db))
    viewer = _seed_account(db, _DEMO_VIEWER["username"], _DEMO_VIEWER["email"])
    if viewer is not None:
        _ensure_profile(db, viewer, **DEMO_VIEWER_PROFILE)
        people[viewer.username] = viewer

    _upgrade_studio_profiles(db, studios)
    posts = _ensure_posts(db, studios, at)
    _ensure_follows(db, people, at)
    _ensure_comments(db, people, posts, at)
    db.commit()


def _seed_account(db: Session, username: str, email: str) -> User | None:
    """The seed's own account, or None if the username is free or someone else's."""
    user = db.query(User).filter(User.username == username).first()
    if user is None or user.email != email:
        return None
    return user


def _ensure_players(db: Session) -> dict[str, User]:
    players = {}
    for player in PLAYERS:
        user = db.query(User).filter(User.username == player.username).first()
        if user is None:
            if db.query(User).filter(User.email == player.email).first() is not None:
                continue  # the email is taken by another account
            user = User(
                user_id=uuid.uuid4(),
                username=player.username,
                email=player.email,
                password_hash=hash_password(SEED_PASSWORD),
            )
            db.add(user)
            db.flush()
            db.add(UserRole(user_id=user.user_id, role_id=PLAYER_ROLE_ID))
        elif user.email != player.email:
            continue  # a real person's account with the same username

        _ensure_profile(
            db, user,
            display_name=player.display_name, bio=player.bio, avatar_url=player.avatar_url,
        )
        players[player.username] = user
    db.flush()
    return players


def _ensure_profile(db: Session, user: User, display_name: str, bio: str, avatar_url: str) -> None:
    """Create the profile if missing; add the avatar only to an untouched seeded one."""
    profile = db.get(UserProfile, user.user_id)
    if profile is None:
        db.add(UserProfile(
            user_id=user.user_id, display_name=display_name, bio=bio, avatar_url=avatar_url,
        ))
    elif (
        profile.avatar_url is None
        and profile.display_name == display_name
        and profile.bio == bio
    ):
        profile.avatar_url = avatar_url


def _upgrade_studio_profiles(db: Session, studios: dict[str, User]) -> None:
    new_profiles = {u["username"]: p for u, p in zip(_USERS, _PROFILES)}
    for username, user in studios.items():
        profile = (
            db.query(DeveloperProfile).filter(DeveloperProfile.user_id == user.user_id).first()
        )
        if profile is None:
            continue
        if profile.bio == LEGACY_STUDIO_BIOS.get(username):
            profile.bio = new_profiles[username]["bio"]
        if profile.avatar_url == LEGACY_STUDIO_AVATARS.get(username):
            profile.avatar_url = new_profiles[username]["avatar_url"]


def _ensure_posts(db: Session, studios: dict[str, User], at) -> dict[str, Post]:
    posts = {}
    for seed in POSTS:
        studio = studios.get(seed.studio)
        if studio is None:
            continue
        post = db.get(Post, seed_id(f"post:{seed.key}"))
        if post is None:
            created = at(seed.days_ago)
            post = Post(
                post_id=seed_id(f"post:{seed.key}"),
                developer_id=studio.user_id,
                body=seed.body,
                created_at=created,
                updated_at=created,
            )
            db.add(post)
        if seed.image_url and post.media_url is None and post.body == seed.body:
            post.media_url = seed.image_url
            post.media_type = POST_MEDIA_IMAGE
        posts[seed.key] = post
    db.flush()
    return posts


def _ensure_follows(db: Session, people: dict[str, User], at) -> None:
    for seed in FOLLOWS:
        follower, followed = people.get(seed.follower), people.get(seed.followed)
        if follower is None or followed is None:
            continue
        if db.get(UserFollowsUser, (follower.user_id, followed.user_id)) is not None:
            continue
        created = at(seed.days_ago)
        db.add(UserFollowsUser(
            follower_id=follower.user_id,
            followed_id=followed.user_id,
            # user_follows_user stores UTC without a zone.
            created_at=created.replace(tzinfo=None),
        ))
        notification = notify_follow(db, follower, followed.user_id)
        if notification is not None:
            notification.created_at = created
    db.flush()


def _ensure_comments(db: Session, people: dict[str, User], posts: dict[str, Post], at) -> None:
    for seed in COMMENTS:
        author = people.get(seed.author)
        if author is None:
            continue
        comment_id = seed_id(f"comment:{seed.key}")
        if db.get(Comment, comment_id) is not None:
            continue

        created = at(seed.days_ago)
        if seed.post is not None:
            post = posts.get(seed.post)
            if post is None:
                continue
            target, owner_id, link = {"post_id": post.post_id}, post.developer_id, post_link(post)
        else:
            clip = (
                db.query(VideoClip)
                .filter(VideoClip.title == seed.clip, VideoClip.status == CLIP_STATUS_ACTIVE)
                .first()
            )
            if clip is None:
                continue
            target, owner_id, link = {"clip_id": clip.clip_id}, clip.developer_id, clip_link(clip)
            # On a fresh database the clips are only seconds old.
            if clip.uploaded_at is not None:
                created = max(created, _as_utc(clip.uploaded_at))

        comment = Comment(
            comment_id=comment_id,
            author_id=author.user_id,
            body=seed.body,
            created_at=created,
            **target,
        )
        db.add(comment)
        db.flush()
        notification = notify_comment(db, comment, owner_id, link)
        if notification is not None:
            notification.created_at = created
    db.flush()


def _as_utc(value: datetime) -> datetime:
    """video_clips stores UTC without a zone."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value
