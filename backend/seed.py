"""
Seed data for homepage demo / E2E testing.

Creates developer users, profiles, games, and video clips using
public test video URLs (no S3 dependency).  Idempotent — skips
creation if seed users already exist.
"""

from __future__ import annotations

import uuid
from sqlalchemy.orm import Session

from models.user import User
from models.role import Role
from models.user_roles import UserRole
from models.developer_profile import DeveloperProfile
from models.follows import UserFollowsGame, UserFollowsUser
from models.game import Game
from models.video_clip import VideoClip
from core.security import hash_password

# Demo password for every seed account (listed in README.md). Local/dev only.
SEED_PASSWORD = "ludera123"
# What older versions of this file stored, unhashed, as the password.
_LEGACY_SEED_PASSWORD = "seed"

PLAYER_ROLE_ID = 1
DEVELOPER_ROLE_ID = 2
ADMIN_ROLE_ID = 3

# Demo gamer for the personalized feed (CAP-45). The feed then shows every
# label: followed game (Glyph Quest), followed studio (Circuit Breaker), and a
# Jev "Similar to Glyph Quest" pick (Starfall Valley), stable across runs.
_DEMO_VIEWER = {
    "username": "demo_player",
    "email": "player@ludera.dev",
}
_DEMO_VIEWER_FOLLOWS_DEVELOPER = "neon_games"
_DEMO_VIEWER_FOLLOWS_GAME = "Glyph Quest"

_ADMIN_USERNAME = "ludera_admin"
_ADMIN_USER = {
    "username": _ADMIN_USERNAME,
    "email": "admin@ludera.dev",
}

# ── Seed constants ───────────────────────────────────────────────────────────

_SENTINEL_USERNAME = "aurora_studio"  # If this user exists, skip seeding

_USERS = [
    {"username": "aurora_studio", "email": "aurora@ludera.dev"},
    {"username": "pixel_forge", "email": "pixel@ludera.dev"},
    {"username": "neon_games", "email": "neon@ludera.dev"},
    {"username": "ember_works", "email": "ember@ludera.dev"},
]

_PROFILES = [
    {
        "studio_name": "Aurora Studio",
        "bio": "A two-person studio making quiet, hand-painted adventures. We like puzzles you solve by looking closely, not by guessing.",
        "avatar_url": "https://api.dicebear.com/9.x/icons/svg?seed=aurora_studio&icon=moonStars&backgroundColor=1e3a8a",
        "banner_url": "https://api.dicebear.com/7.x/shapes/svg?seed=Aurora",
    },
    {
        "studio_name": "Pixel Forge",
        "bio": "Three friends making fast action games with a retro look. Our one rule: every input should feel instant.",
        "avatar_url": "https://api.dicebear.com/9.x/icons/svg?seed=pixel_forge&icon=controller&backgroundColor=ea580c",
        "banner_url": "https://api.dicebear.com/7.x/shapes/svg?seed=Pixel",
    },
    {
        "studio_name": "Neon Games",
        "bio": "Puzzle and adventure games about systems you can take apart, from hacking a rogue AI to learning a language of magic glyphs.",
        "avatar_url": "https://api.dicebear.com/9.x/icons/svg?seed=neon_games&icon=puzzle&backgroundColor=a21caf",
        "banner_url": "https://api.dicebear.com/7.x/shapes/svg?seed=Neon",
    },
    {
        "studio_name": "Ember Works",
        "bio": "Story-driven games with a strong sense of place, from the eerie halls of a dead space station to a sunny glass greenhouse.",
        "avatar_url": "https://api.dicebear.com/9.x/icons/svg?seed=ember_works&icon=sun&backgroundColor=7f1d1d",
        "banner_url": "https://api.dicebear.com/7.x/shapes/svg?seed=Ember",
    },
]

# Bios the seed shipped before CAP-70. seed_demo_content.py replaces a studio's
# bio only while it still matches one of these, so edits made in the app stay.
LEGACY_STUDIO_BIOS = {
    "aurora_studio": "Crafting atmospheric adventure games with hand-painted visuals.",
    "pixel_forge": "Retro-inspired platformers and action RPGs with tight controls.",
    "neon_games": "Cyberpunk puzzlers and strategy titles with neon aesthetics.",
    "ember_works": "Story-driven horror and simulation experiences.",
}

# Avatars the seed shipped before CAP-70 (initials only). Replaced the same way
# as the bios above: only while a studio still has its old one.
LEGACY_STUDIO_AVATARS = {
    "aurora_studio": "https://api.dicebear.com/7.x/initials/svg?seed=Aurora",
    "pixel_forge": "https://api.dicebear.com/7.x/initials/svg?seed=Pixel",
    "neon_games": "https://api.dicebear.com/7.x/initials/svg?seed=Neon",
    "ember_works": "https://api.dicebear.com/7.x/initials/svg?seed=Ember",
}

_GAMES = [
    # dev 0 – aurora_studio
    {"title": "Starfall Valley", "genre": "Adventure", "description": "Explore a mystical valley filled with ancient ruins and celestial puzzles.", "platform": "PC", "status": "early_access", "demo_url": None, "cover_image_url": "https://picsum.photos/seed/starfall-valley/600/900"},
    {"title": "Tide Keeper", "genre": "Strategy", "description": "A coastal survival adventure where you protect a lighthouse from rising seas.", "platform": "PC", "status": "released", "demo_url": None, "cover_image_url": "https://picsum.photos/seed/tide-keeper/600/900"},
    # dev 1 – pixel_forge
    {"title": "Chrono Blade", "genre": "RPG", "description": "Fast-paced action RPG with time-manipulation mechanics.", "platform": "PC", "status": "in_development", "demo_url": None, "cover_image_url": "https://picsum.photos/seed/chrono-blade/600/900"},
    {"title": "Neon Drift", "genre": "Racing", "description": "Retro racing through procedurally generated cyberpunk cities.", "platform": "PC", "status": "early_access", "demo_url": "/demos/neon-drift/index.html", "cover_image_url": "https://picsum.photos/seed/neon-drift/600/900"},
    # dev 2 – neon_games
    {"title": "Circuit Breaker", "genre": "Puzzle", "description": "Hack your way through a rogue AI's security grid in this puzzle-strategy hybrid.", "platform": "PC", "status": "released", "demo_url": "/demos/circuit-breaker/index.html", "cover_image_url": "https://picsum.photos/seed/circuit-breaker/600/900"},
    {"title": "Glyph Quest", "genre": "Adventure", "description": "Decipher ancient glyphs to unlock magical powers in a top-down adventure.", "platform": "Web", "status": "in_development", "demo_url": None, "cover_image_url": "https://picsum.photos/seed/glyph-quest/600/900"},
    # dev 3 – ember_works
    {"title": "Hollow Signal", "genre": "Horror", "description": "Investigate strange radio signals in an abandoned space station. Psychological horror.", "platform": "PC", "status": "early_access", "demo_url": None, "cover_image_url": "https://picsum.photos/seed/hollow-signal/600/900"},
    {"title": "Greenhouse", "genre": "Cozy", "description": "Cozy simulation — grow exotic plants and build the ultimate botanical garden.", "platform": "Web", "status": "released", "demo_url": None, "cover_image_url": "https://picsum.photos/seed/greenhouse/600/900"},
]

# Also used by db/migrations.py to backfill genres on DBs seeded before
# games had a genre column.
SEED_GAME_GENRES = {game["title"]: game["genre"] for game in _GAMES}

# Two seed games ship a playable web build (frontend/public/demos/, embedded on
# the game page); the rest have no demo rather than a dead placeholder link.
# db/migrations.py uses this to replace the old https://ludera.dev/demo/...
# placeholders on DBs seeded before.
SEED_DEMO_URLS = {game["title"]: game["demo_url"] for game in _GAMES}

# Public test videos (same ones used elsewhere in the codebase)
_TEST_VIDEOS = [
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4",
]

_CLIP_TITLES = [
    "Starfall Valley — First Look",
    "Tide Keeper — Lighthouse Defense",
    "Chrono Blade — Boss Fight",
    "Neon Drift — City Escape",
    "Circuit Breaker — Puzzle Showcase",
    "Glyph Quest — Magic System",
    "Hollow Signal — Opening Scene",
    "Greenhouse — Garden Tour",
    "Starfall Valley — Cave Exploration",
    "Chrono Blade — Combo System",
]


def upgrade_legacy_seed_passwords(db: Session) -> None:
    """Give seed accounts from older local databases the documented password.

    Older seeds stored the literal string "seed". Run this before the generic
    password-hashing migration so those accounts end up with SEED_PASSWORD
    (like freshly seeded ones) instead of a hash of "seed".
    """
    usernames = [_ADMIN_USERNAME, _DEMO_VIEWER["username"]] + [u["username"] for u in _USERS]
    users = (
        db.query(User)
        .filter(User.username.in_(usernames), User.password_hash == _LEGACY_SEED_PASSWORD)
        .all()
    )
    for user in users:
        user.password_hash = hash_password(SEED_PASSWORD)
    db.commit()


def seed_admin_user(db: Session) -> uuid.UUID:
    """Ensure a demo admin account exists and return its UUID.

    Idempotent: runs every startup. Creates `ludera_admin` with role_id=3
    if missing so `/admin/moderation` is usable out of the box.
    """
    admin = db.query(User).filter(User.username == _ADMIN_USERNAME).first()
    if admin is None:
        admin = User(
            user_id=uuid.uuid4(),
            password_hash=hash_password(SEED_PASSWORD),
            **_ADMIN_USER,
        )
        db.add(admin)
        db.flush()

    has_admin_role = (
        db.query(UserRole)
        .filter(UserRole.user_id == admin.user_id, UserRole.role_id == ADMIN_ROLE_ID)
        .first()
        is not None
    )
    if not has_admin_role:
        db.add(UserRole(user_id=admin.user_id, role_id=ADMIN_ROLE_ID))

    db.commit()
    return admin.user_id


def seed_demo_viewer(db: Session) -> uuid.UUID | None:
    """Ensure `demo_player` exists and follows the demo studio and game.

    Idempotent: runs every startup, after seed_homepage_data. Returns the
    viewer's UUID, or None if the seed studio/game are missing.
    """
    developer = (
        db.query(User).filter(User.username == _DEMO_VIEWER_FOLLOWS_DEVELOPER).first()
    )
    game = db.query(Game).filter(Game.title == _DEMO_VIEWER_FOLLOWS_GAME).first()
    if developer is None or game is None:
        return None

    viewer = db.query(User).filter(User.username == _DEMO_VIEWER["username"]).first()
    if viewer is None:
        viewer = User(user_id=uuid.uuid4(), password_hash=hash_password(SEED_PASSWORD), **_DEMO_VIEWER)
        db.add(viewer)
        db.flush()
        db.add(UserRole(user_id=viewer.user_id, role_id=PLAYER_ROLE_ID))

    if db.get(UserFollowsUser, (viewer.user_id, developer.user_id)) is None:
        db.add(UserFollowsUser(follower_id=viewer.user_id, followed_id=developer.user_id))
    if db.get(UserFollowsGame, (viewer.user_id, game.game_id)) is None:
        db.add(UserFollowsGame(user_id=viewer.user_id, game_id=game.game_id))

    db.commit()
    return viewer.user_id


def seed_homepage_data(db: Session) -> None:
    """Create seed users, profiles, games, and clips if not already present."""
    # Idempotency check
    existing = db.query(User).filter(User.username == _SENTINEL_USERNAME).first()
    if existing is not None:
        return

    # 1. Create users
    user_ids: list[uuid.UUID] = []
    for udata in _USERS:
        uid = uuid.uuid4()
        user_ids.append(uid)
        db.add(User(user_id=uid, password_hash=hash_password(SEED_PASSWORD), **udata))

    db.flush()

    # 2. Assign Developer role
    for uid in user_ids:
        db.add(UserRole(user_id=uid, role_id=DEVELOPER_ROLE_ID))

    db.flush()

    # 3. Create developer profiles
    for i, pdata in enumerate(_PROFILES):
        db.add(DeveloperProfile(user_id=user_ids[i], **pdata))

    db.flush()

    # 4. Create games (2 per developer)
    game_ids: list[uuid.UUID] = []
    dev_index = [0, 0, 1, 1, 2, 2, 3, 3]
    for i, gdata in enumerate(_GAMES):
        gid = uuid.uuid4()
        game_ids.append(gid)
        db.add(Game(
            game_id=gid,
            developer_id=user_ids[dev_index[i]],
            approval_status="approved",
            **gdata,
        ))

    db.flush()

    # 5. Create video clips (10 clips spread across games)
    clip_game_index = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2]
    for i in range(10):
        gi = clip_game_index[i]
        db.add(
            VideoClip(
                game_id=game_ids[gi],
                developer_id=user_ids[dev_index[gi]],
                title=_CLIP_TITLES[i],
                s3_key=f"seed/clip-{i}.mp4",
                playback_url=_TEST_VIDEOS[i],
                file_size_bytes=50_000_000,
                duration_seconds=60,
                status="active",
            )
        )

    db.commit()
