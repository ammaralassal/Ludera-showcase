"""Clip analytics for a studio's own clips (CAP-52).

Definitions
-----------
- View: playback started for a clip in one browser session. Stored once per
  (clip, session) in ``clip_views``; replays and loops in the same session
  are not new views.
- Likes: rows in ``clip_likes`` (CAP-47).
- Watch time: the sum of ``clip_watch_events.watched_seconds`` (CAP-54).
- Click-through: a viewer followed a clip to ``/game/[gameId]``. One row in
  ``clip_click_throughs`` per click.
- Click-through rate: click-throughs / views, null when a clip has no views.
- Donations (CAP-53): completed rows in ``donations`` per game, plus the
  studio's latest donations.

The studio report is two queries: one for the developer's games, one for the
clips with every metric. Each metric is pre-aggregated per clip in its own
subquery and LEFT JOINed, so clips without activity come back as zeros and
the joins never multiply rows.
"""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from models.clip_analytics import ClipClickThrough, ClipView
from models.clip_like import ClipLike
from models.clip_watch import ClipWatchEvent
from models.game import Game
from models.video_clip import (
    CLIP_STATUS_DELETED,
    CLIP_STATUS_UPLOADING,
    VideoClip,
)
from schemas.clip_analytics import (
    AnalyticsTotals,
    ClipAnalytics,
    GameAnalytics,
    StudioAnalytics,
)
from schemas.donation import RecentDonation
from services import donations as donation_stats
from services.s3 import clip_playback_url

# Clips that never finished uploading or were removed are not part of the report.
HIDDEN_STATUSES = (CLIP_STATUS_UPLOADING, CLIP_STATUS_DELETED)


def record_view(db: Session, clip_id: UUID, session_id: str, user_id: UUID | None) -> bool:
    """Store one view. False when this session already viewed the clip."""
    stmt = (
        insert(ClipView)
        .values(clip_id=clip_id, session_id=session_id, user_id=user_id)
        .on_conflict_do_nothing(constraint="uq_clip_views_clip_session")
        .returning(ClipView.view_id)
    )
    inserted = db.execute(stmt).first()
    db.commit()
    return inserted is not None


def record_click_through(
    db: Session, clip_id: UUID, source: str, user_id: UUID | None
) -> ClipClickThrough:
    event = ClipClickThrough(clip_id=clip_id, source=source, user_id=user_id)
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def _rate(click_throughs: int, views: int) -> float | None:
    return click_throughs / views if views > 0 else None


def _per_clip(db: Session, developer_id: UUID, key, value, label: str):
    """``SELECT clip_id, <value> FROM <events> JOIN video_clips ... GROUP BY clip_id``,
    limited to one developer's clips."""
    return (
        db.query(key.label("clip_id"), value.label(label))
        .join(VideoClip, VideoClip.clip_id == key)
        .filter(VideoClip.developer_id == developer_id)
        .group_by(key)
        .subquery()
    )


def studio_analytics(db: Session, developer_id: UUID) -> StudioAnalytics:
    views = _per_clip(db, developer_id, ClipView.clip_id, func.count(ClipView.view_id), "n")
    likes = _per_clip(db, developer_id, ClipLike.clip_id, func.count(ClipLike.user_id), "n")
    watch = _per_clip(
        db,
        developer_id,
        ClipWatchEvent.clip_id,
        func.sum(ClipWatchEvent.watched_seconds),
        "n",
    )
    clicks = _per_clip(
        db,
        developer_id,
        ClipClickThrough.clip_id,
        func.count(ClipClickThrough.event_id),
        "n",
    )

    rows = (
        db.query(
            VideoClip,
            Game.title,
            func.coalesce(views.c.n, 0),
            func.coalesce(likes.c.n, 0),
            func.coalesce(watch.c.n, 0.0),
            func.coalesce(clicks.c.n, 0),
        )
        .join(Game, Game.game_id == VideoClip.game_id)
        .outerjoin(views, views.c.clip_id == VideoClip.clip_id)
        .outerjoin(likes, likes.c.clip_id == VideoClip.clip_id)
        .outerjoin(watch, watch.c.clip_id == VideoClip.clip_id)
        .outerjoin(clicks, clicks.c.clip_id == VideoClip.clip_id)
        .filter(
            VideoClip.developer_id == developer_id,
            VideoClip.status.notin_(HIDDEN_STATUSES),
        )
        .order_by(
            func.coalesce(views.c.n, 0).desc(),
            VideoClip.uploaded_at.desc(),
            VideoClip.clip_id,
        )
        .all()
    )

    clips = [
        ClipAnalytics(
            clip_id=clip.clip_id,
            game_id=clip.game_id,
            game_title=game_title,
            title=clip.title,
            status=clip.status,
            playback_url=clip_playback_url(clip),
            duration_seconds=clip.duration_seconds,
            uploaded_at=clip.uploaded_at,
            views=int(n_views),
            likes=int(n_likes),
            watch_seconds=round(float(n_watch), 1),
            click_throughs=int(n_clicks),
            click_through_rate=_rate(int(n_clicks), int(n_views)),
        )
        for clip, game_title, n_views, n_likes, n_watch, n_clicks in rows
    ]

    funding = donation_stats.totals_by_game(db, developer_id)
    no_funding = donation_stats.GameTotals()
    games_by_id: dict[UUID, GameAnalytics] = {
        game.game_id: GameAnalytics(
            game_id=game.game_id,
            title=game.title,
            approval_status=game.approval_status,
            clips=0,
            views=0,
            likes=0,
            watch_seconds=0.0,
            click_throughs=0,
            funding_goal_cents=game.funding_goal_cents,
            raised_cents=funding.get(game.game_id, no_funding).raised_cents,
            donations=funding.get(game.game_id, no_funding).donations,
            donors=funding.get(game.game_id, no_funding).donors,
        )
        for game in (
            db.query(Game)
            .filter(Game.developer_id == developer_id)
            .order_by(Game.title, Game.game_id)
            .all()
        )
    }
    for clip in clips:
        game = games_by_id.get(clip.game_id)
        if game is None:
            continue
        game.clips += 1
        game.views += clip.views
        game.likes += clip.likes
        game.watch_seconds = round(game.watch_seconds + clip.watch_seconds, 1)
        game.click_throughs += clip.click_throughs

    total_views = sum(c.views for c in clips)
    total_clicks = sum(c.click_throughs for c in clips)
    totals = AnalyticsTotals(
        games=len(games_by_id),
        clips=len(clips),
        views=total_views,
        likes=sum(c.likes for c in clips),
        watch_seconds=round(sum(c.watch_seconds for c in clips), 1),
        click_throughs=total_clicks,
        click_through_rate=_rate(total_clicks, total_views),
        raised_cents=sum(t.raised_cents for t in funding.values()),
        donations=sum(t.donations for t in funding.values()),
        donors=donation_stats.studio_donor_count(db, developer_id),
    )
    recent = [
        RecentDonation(
            donation_id=donation.donation_id,
            game_id=donation.game_id,
            game_title=game_title,
            donor_username=donor_username,
            amount_cents=donation.amount_cents,
            completed_at=donation.completed_at,
        )
        for donation, game_title, donor_username in donation_stats.recent_donations(
            db, developer_id
        )
    ]
    return StudioAnalytics(
        totals=totals,
        games=list(games_by_id.values()),
        clips=clips,
        recent_donations=recent,
    )
