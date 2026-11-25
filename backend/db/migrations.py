"""
Lightweight idempotent startup migrations.

Applies column-add migrations that were introduced after the initial
Base.metadata.create_all() snapshot. Each block checks information_schema
and is a no-op on databases that already have the column.

Swap for Alembic once the team needs migration history or multi-step
data migrations.
"""

from sqlalchemy import text
from sqlalchemy.orm import Session

from core.security import hash_password, is_password_hash
from seed import SEED_DEMO_URLS, SEED_GAME_GENRES
from models.clip_analytics import ClipClickThrough, ClipView
from models.donation import Donation
from models.users_game_list import UsersGameList


def _rebuild_player_library(db: Session) -> None:
    """Replace the unused developer-shaped table. A second run finds user_id and stops."""
    if not _column_exists(db, "users_game_list", "developer_id"):
        return
    if _column_exists(db, "users_game_list", "user_id"):
        return
    db.execute(text("DROP TABLE users_game_list"))
    db.commit()
    UsersGameList.__table__.create(bind=db.get_bind())
    db.commit()


def _column_exists(db: Session, table: str, column: str) -> bool:
    row = db.execute(
        text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_name = :t AND column_name = :c"
        ),
        {"t": table, "c": column},
    ).first()
    return row is not None


def run_migrations(db: Session) -> None:
    # Game approval workflow
    if not _column_exists(db, "games", "approval_status"):
        db.execute(text(
            "ALTER TABLE games ADD COLUMN approval_status "
            "VARCHAR(20) NOT NULL DEFAULT 'pending_approval'"
        ))
        db.execute(text("ALTER TABLE games ADD COLUMN rejection_reason TEXT"))
        # Grandfather: games created before moderation existed are approved.
        db.execute(text("UPDATE games SET approval_status = 'approved'"))
        db.commit()

    # Seed-data backfill (idempotent). Covers the case where the DB was
    # first created under the new ORM schema: create_all() built the games
    # table with a 'pending_approval' default before this module ran, and
    # seed.py's earlier revisions inserted games without an explicit status,
    # so the fixtures ended up stuck pending. Flip the known seed users'
    # games to approved so the demo homepage has content.
    db.execute(text("""
        UPDATE games SET approval_status = 'approved'
        WHERE approval_status = 'pending_approval'
          AND developer_id IN (
              SELECT user_id FROM users
              WHERE username IN (
                  'aurora_studio', 'pixel_forge', 'neon_games', 'ember_works'
              )
          )
    """))
    db.commit()

    # Clip rejection reason
    if not _column_exists(db, "video_clips", "rejection_reason"):
        db.execute(text("ALTER TABLE video_clips ADD COLUMN rejection_reason TEXT"))
        db.commit()

    # Game cover image (CAP-36 homepage redesign)
    if not _column_exists(db, "games", "cover_image_url"):
        db.execute(text("ALTER TABLE games ADD COLUMN cover_image_url TEXT"))
        db.commit()

    # Seed-data backfill: paint covers on already-seeded fixtures so existing
    # local DBs render the redesigned homepage with images. Idempotent —
    # only fills nulls for the four known seed studios.
    db.execute(text("""
        UPDATE games SET cover_image_url = 'https://picsum.photos/seed/'
            || regexp_replace(lower(title), '\\s+', '-', 'g') || '/600/900'
        WHERE cover_image_url IS NULL
          AND developer_id IN (
              SELECT user_id FROM users
              WHERE username IN (
                  'aurora_studio', 'pixel_forge', 'neon_games', 'ember_works'
              )
          )
    """))
    db.commit()

    # The first users_game_list stored a generated game_id and a developer_id.
    # Nothing read those rows. A library is the player and the game they saved.
    _rebuild_player_library(db)

    # Game genre (filter by genre)
    if not _column_exists(db, "games", "genre"):
        db.execute(text("ALTER TABLE games ADD COLUMN genre VARCHAR(20)"))
        db.commit()

    # Seed-data backfill: tag already-seeded fixtures so genre filters have
    # demo content. Idempotent — only fills nulls for the known seed studios.
    for title, genre in SEED_GAME_GENRES.items():
        db.execute(
            text("""
                UPDATE games SET genre = :genre
                WHERE genre IS NULL AND title = :title
                  AND developer_id IN (
                      SELECT user_id FROM users
                      WHERE username IN (
                          'aurora_studio', 'pixel_forge', 'neon_games', 'ember_works'
                      )
                  )
            """),
            {"genre": genre, "title": title},
        )
    db.commit()

    # Seed-data backfill: swap the unplayable https://ludera.dev/demo/...
    # placeholders for the checked-in demo builds (or no demo). Idempotent —
    # only touches seed studios' games that still have a placeholder.
    for title, demo_url in SEED_DEMO_URLS.items():
        db.execute(
            text("""
                UPDATE games SET demo_url = :demo_url
                WHERE title = :title
                  AND demo_url LIKE 'https://ludera.dev/demo/%'
                  AND developer_id IN (
                      SELECT user_id FROM users
                      WHERE username IN (
                          'aurora_studio', 'pixel_forge', 'neon_games', 'ember_works'
                      )
                  )
            """),
            {"demo_url": demo_url, "title": title},
        )
    db.commit()

    # Clip analytics (CAP-52): additive event tables. create_all() already
    # builds them on startup; checkfirst makes this a no-op when they exist
    # and keeps the step safe if migrations run on their own.
    for table in (ClipView.__table__, ClipClickThrough.__table__):
        table.create(bind=db.get_bind(), checkfirst=True)
    db.commit()

    # Watch rate limit: anonymous viewers are counted by a hash of their IP.
    if not _column_exists(db, "clip_watch_events", "client_hash"):
        db.execute(text("ALTER TABLE clip_watch_events ADD COLUMN client_hash VARCHAR(64)"))
        db.execute(text(
            "CREATE INDEX IF NOT EXISTS ix_clip_watch_events_clip_client_created "
            "ON clip_watch_events (clip_id, client_hash, created_at)"
        ))
        db.commit()

    # Following feed: new-post notifications. They keep post_id so deleting
    # the post deletes them, and the type check gains 'post'.
    if not _column_exists(db, "notifications", "post_id"):
        db.execute(text(
            "ALTER TABLE notifications ADD COLUMN post_id UUID "
            "REFERENCES posts(post_id) ON DELETE CASCADE"
        ))
        db.commit()
    _allow_post_notifications(db)

    # Donations (CAP-53): additive. A nullable goal column on games and a new
    # donations table. Neither touches existing rows.
    if not _column_exists(db, "games", "funding_goal_cents"):
        db.execute(text("ALTER TABLE games ADD COLUMN funding_goal_cents INTEGER"))
        db.commit()
    Donation.__table__.create(bind=db.get_bind(), checkfirst=True)
    db.commit()

    # Password hashing (CAP-57): older rows stored the raw password.
    hash_plaintext_passwords(db)


def _allow_post_notifications(db: Session) -> None:
    """Widen ck_notifications_type to include 'post'. A second run finds it and stops."""
    definition = db.execute(text(
        "SELECT pg_get_constraintdef(oid) FROM pg_constraint "
        "WHERE conname = 'ck_notifications_type'"
    )).scalar()
    if definition is not None and "'post'" in definition:
        return
    db.execute(text("ALTER TABLE notifications DROP CONSTRAINT IF EXISTS ck_notifications_type"))
    db.execute(text(
        "ALTER TABLE notifications ADD CONSTRAINT ck_notifications_type "
        "CHECK (type IN ('follow', 'comment', 'post'))"
    ))
    db.commit()


def hash_plaintext_passwords(db: Session) -> int:
    """Hash every users.password_hash value that is not a hash yet.

    Idempotent: values that are already hashes are left untouched, so running
    it again changes nothing. Returns the number of rows updated.
    """
    rows = db.execute(text("SELECT user_id, password_hash FROM users")).all()
    updated = 0
    for user_id, stored in rows:
        if stored and not is_password_hash(stored):
            db.execute(
                text("UPDATE users SET password_hash = :h WHERE user_id = :id"),
                {"h": hash_password(stored), "id": user_id},
            )
            updated += 1
    db.commit()
    return updated
