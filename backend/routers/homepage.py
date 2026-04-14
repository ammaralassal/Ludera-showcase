"""
GET /homepage — single aggregated endpoint for the landing page.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from db.deps import get_db
from models.game import Game
from models.video_clip import VideoClip
from models.user import User
from models.developer_profile import DeveloperProfile
from schemas.homepage import (
    ClipWithGame,
    DeveloperCard,
    GameWithDeveloper,
    HomepageResponse,
)

router = APIRouter(tags=["homepage"])

HARDCODED_CATEGORIES = [
    "Action",
    "RPG",
    "Puzzle",
    "Adventure",
    "Platformer",
    "Strategy",
    "Simulation",
    "Horror",
]


def _game_with_dev(game: Game, user: User, profile: DeveloperProfile | None, clip_count: int) -> GameWithDeveloper:
    return GameWithDeveloper(
        game_id=game.game_id,
        developer_id=game.developer_id,
        title=game.title,
        description=game.description,
        platform=game.platform,
        demo_url=game.demo_url,
        status=game.status,
        created_at=game.created_at,
        developer_username=user.username,
        studio_name=profile.studio_name if profile else None,
        clip_count=clip_count,
    )


@router.get("/homepage", response_model=HomepageResponse, summary="Homepage data")
def get_homepage(db: Session = Depends(get_db)) -> HomepageResponse:
    # ── Trending clips (10 newest active) ────────────────────────────────
    clip_rows = (
        db.query(VideoClip, Game, User)
        .join(Game, VideoClip.game_id == Game.game_id)
        .join(User, VideoClip.developer_id == User.user_id)
        .filter(VideoClip.status == "active")
        .order_by(VideoClip.uploaded_at.desc())
        .limit(10)
        .all()
    )

    trending_clips = [
        ClipWithGame(
            clip_id=clip.clip_id,
            game_id=clip.game_id,
            developer_id=clip.developer_id,
            title=clip.title,
            playback_url=clip.playback_url,
            file_size_bytes=clip.file_size_bytes,
            duration_seconds=clip.duration_seconds,
            status=clip.status,
            uploaded_at=clip.uploaded_at,
            game_title=game.title,
            developer_username=user.username,
        )
        for clip, game, user in clip_rows
    ]

    # ── Clip counts per game (for badges) ────────────────────────────────
    clip_counts_q = (
        db.query(VideoClip.game_id, func.count(VideoClip.clip_id))
        .filter(VideoClip.status == "active")
        .group_by(VideoClip.game_id)
        .all()
    )
    clip_counts: dict = {gid: cnt for gid, cnt in clip_counts_q}

    # ── Featured games (8 newest approved) ───────────────────────────────
    game_rows = (
        db.query(Game, User, DeveloperProfile)
        .join(User, Game.developer_id == User.user_id)
        .outerjoin(DeveloperProfile, DeveloperProfile.user_id == User.user_id)
        .filter(Game.approval_status == "approved")
        .order_by(Game.created_at.desc())
        .limit(8)
        .all()
    )

    featured_games = [
        _game_with_dev(game, user, profile, clip_counts.get(game.game_id, 0))
        for game, user, profile in game_rows
    ]

    # ── Featured game (hero) — pick the first game that has clips ────────
    featured_game = next(
        (g for g in featured_games if g.clip_count > 0),
        featured_games[0] if featured_games else None,
    )

    # ── Featured developers (6) ──────────────────────────────────────────
    dev_rows = (
        db.query(DeveloperProfile, User)
        .join(User, DeveloperProfile.user_id == User.user_id)
        .order_by(DeveloperProfile.created_at.desc())
        .limit(6)
        .all()
    )

    featured_developers = [
        DeveloperCard(
            user_id=user.user_id,
            username=user.username,
            studio_name=profile.studio_name,
            bio=profile.bio,
            avatar_url=profile.avatar_url,
        )
        for profile, user in dev_rows
    ]

    # ── Categories ───────────────────────────────────────────────────────
    platform_rows = db.query(Game.platform).distinct().all()
    platforms = [r[0] for r in platform_rows]
    categories = sorted(set(HARDCODED_CATEGORIES + platforms))

    return HomepageResponse(
        featured_game=featured_game,
        trending_clips=trending_clips,
        featured_games=featured_games,
        featured_developers=featured_developers,
        categories=categories,
    )
