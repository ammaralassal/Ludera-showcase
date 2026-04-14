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
