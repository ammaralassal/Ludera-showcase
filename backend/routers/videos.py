"""
/videos  — gameplay clip management endpoints.

Endpoints
---------
POST   /videos/upload          Upload a new MP4 clip (multipart/form-data).
GET    /videos                 List all clips owned by the current developer.
GET    /videos/{clip_id}       Get metadata + a fresh playback URL for a clip.
DELETE /videos/{clip_id}       Soft-delete a clip (marks status='deleted').
DELETE /videos/{clip_id}/hard  Hard-delete: removes DB row AND S3 object.

Access control
--------------
Every endpoint requires the caller to supply a ``X-Developer-Id`` header
containing a valid developer UUID.  The handler verifies that a ``user_roles``
row exists for that user with ``role_id = 2`` (Developer).

Note: A full JWT-based auth system has not been implemented yet in this
codebase.  The header-based approach is intentionally minimal and should be
replaced with JWT middleware once authentication is wired up.
"""

from __future__ import annotations

import io
import logging
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Form, Header, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session

from db.deps import get_db
from models.user_roles import UserRole
from models.video_clip import (
    VideoClip,
    CLIP_STATUS_UPLOADING,
    CLIP_STATUS_ACTIVE,
    CLIP_STATUS_DELETED,
    CLIP_STATUS_PENDING_APPROVAL,
    CLIP_STATUS_REJECTED,
)

# Statuses the owning developer should see on their portal.
# Excludes UPLOADING (in-flight) and DELETED (soft-deleted).
DEV_VISIBLE_CLIP_STATUSES = (
    CLIP_STATUS_ACTIVE,
    CLIP_STATUS_PENDING_APPROVAL,
    CLIP_STATUS_REJECTED,
)
from models.clip_like import ClipLike
from models.follows import UserFollowsGame, UserFollowsUser
from models.users_game_list import UsersGameList
from models.game import Game
from models.user import User
from schemas.game import Genre
from schemas.video_clip import (
    FeedClipResponse,
    FeedListResponse,
    FeedTrace,
    TraceGame,
    TraceStudio,
    VideoClipListResponse,
    VideoClipResponse,
)
from services import s3 as s3_service
from services import jev
from services.clip_likes import counts_for_clips as like_counts_for_clips
from services.clip_likes import liked_ids_for_user
from services.comments import count_for_clips
from services.recommendations import (
    RANKER_JEV,
    RANKER_RULES,
    SIMILAR_MIN_PROBABILITY,
    SIMILAR_MIN_SCORE,
    RankInput,
    Viewer,
    recommend,
)
from services.watch_time import RANKER_WATCH, has_recent_watch, with_recent_watch_order
from services.video_validation import validate_clip

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/videos", tags=["videos"])

# Role ID that identifies a Developer (matches seeded roles in main.py).
DEVELOPER_ROLE_ID = 2


# ---------------------------------------------------------------------------
# Dependency: resolve & authorise developer
# ---------------------------------------------------------------------------

def require_developer(
    x_developer_id: str = Header(
        ...,
        alias="X-Developer-Id",
        description="UUID of the authenticated developer making the request.",
    ),
    db: Session = Depends(get_db),
) -> UUID:
    """
    Validate the X-Developer-Id header and confirm the user has the
    Developer role.  Returns the resolved developer UUID.

    Raises 401 if the header is missing or malformed.
    Raises 403 if the user does not hold the Developer role.
    """
    try:
        dev_uuid = UUID(x_developer_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-Developer-Id header must be a valid UUID.",
        )

    role_row = (
        db.query(UserRole)
        .filter(
            UserRole.user_id == dev_uuid,
            UserRole.role_id == DEVELOPER_ROLE_ID,
        )
        .first()
    )
    if role_row is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Access denied. This endpoint is restricted to users with "
                "the Developer role."
            ),
        )

    return dev_uuid


# ---------------------------------------------------------------------------
# Helper: fetch a clip owned by the developer (or 404)
# ---------------------------------------------------------------------------

def _get_owned_clip(
    db: Session,
    clip_id: UUID,
    developer_id: UUID,
    *,
    exclude_deleted: bool = False,
) -> VideoClip:
    query = db.query(VideoClip).filter(
        VideoClip.clip_id == clip_id,
        VideoClip.developer_id == developer_id,
    )
    if exclude_deleted:
        query = query.filter(VideoClip.status != CLIP_STATUS_DELETED)

    clip = query.first()
    if clip is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Clip {clip_id} not found.",
        )
    return clip


# ---------------------------------------------------------------------------
# Helper: build response DTO from ORM row
# ---------------------------------------------------------------------------

def _clip_response(clip: VideoClip, fresh_url: bool = False) -> VideoClipResponse:
    """Construct a ``VideoClipResponse`` from a ``VideoClip`` ORM object.

    Parameters
    ----------
    fresh_url:
        When *True*, generate a fresh presigned URL instead of returning
        the stored one.  Useful for single-clip GET requests where the
        stored URL may be stale.
    """
    playback_url = clip.playback_url
    if fresh_url:
        try:
            playback_url = s3_service.generate_playback_url(clip.clip_id)
        except Exception as exc:
            logger.warning("Could not refresh playback URL for clip %s: %s", clip.clip_id, exc)

    return VideoClipResponse(
        clip_id=clip.clip_id,
        game_id=clip.game_id,
        developer_id=clip.developer_id,
        title=clip.title,
        playback_url=playback_url,
        file_size_bytes=clip.file_size_bytes,
        duration_seconds=clip.duration_seconds,
        status=clip.status,
        uploaded_at=clip.uploaded_at,
    )


# ---------------------------------------------------------------------------
# GET /videos/feed  (public, no auth)
# ---------------------------------------------------------------------------

@router.get(
    "/feed",
    response_model=FeedListResponse,
    summary="Public video feed",
    description=(
        "Returns all active clips for the public feed. No auth required. "
        "Pass `viewer_id` to rank the feed for that user when they follow a "
        "game or a studio (Jev, with a rules fallback). Otherwise the feed "
        "sorts by recent watch volume, then by upload time. "
        "`genre` keeps only clips of games in that genre. "
        "`explain=true` adds a ranking trace; `fresh=true` skips the Jev cache."
    ),
)
def public_feed(
    limit: int = 20,
    offset: int = 0,
    game_id: UUID | None = None,
    viewer_id: UUID | None = None,
    genre: Genre | None = None,
    explain: bool = False,
    fresh: bool = False,
    db: Session = Depends(get_db),
) -> FeedListResponse:
    """Public feed of all active clips, personalized when ``viewer_id`` is set.

    ``explain`` adds a ``trace`` of how the feed was ranked (the Jev demo
    drawer). ``fresh`` skips the Jev cache so the drawer shows a live call.
    """
    query = (
        db.query(VideoClip, User.username, Game.title, Game.description, Game.genre)
        .join(User, User.user_id == VideoClip.developer_id)
        .join(Game, Game.game_id == VideoClip.game_id)
        .filter(VideoClip.status == CLIP_STATUS_ACTIVE)
        # clip_id breaks upload-time ties (seed clips share one timestamp) so
        # pages never repeat or skip a clip.
        .order_by(VideoClip.uploaded_at.desc(), VideoClip.clip_id)
    )
    if game_id is not None:
        query = query.filter(VideoClip.game_id == game_id)
    if genre is not None:
        query = query.filter(Game.genre == genre.value)

    viewer = _load_viewer(db, viewer_id) if viewer_id and game_id is None else None

    if viewer is None or not (viewer.has_preferences or explain):
        total = query.count()
        rows = with_recent_watch_order(query, db).offset(offset).limit(limit).all()
        return FeedListResponse(
            items=_with_likes(
                db,
                _with_comment_counts(
                    db,
                    [
                        _feed_clip(clip, username, game_genre)
                        for clip, username, _t, _d, game_genre in rows
                    ],
                ),
                viewer_id,
            ),
            total=total,
            ranker=RANKER_WATCH if has_recent_watch(db) else "recency",
        )

    # Rank the whole pool, then paginate, so page 1 holds the best matches.
    rows = query.all()
    by_id = {
        clip.clip_id: (clip, username, game_genre) for clip, username, _t, _d, game_genre in rows
    }
    ranking = recommend(
        [
            RankInput(
                clip_id=clip.clip_id,
                game_id=clip.game_id,
                developer_id=clip.developer_id,
                uploaded_at=clip.uploaded_at,
                developer_username=username,
                game_title=title,
                game_description=description or "",
            )
            for clip, username, title, description, _g in rows
        ],
        viewer,
        fresh=fresh,
    )
    page = ranking.clips[offset : offset + limit]
    return FeedListResponse(
        items=_with_likes(
            db,
            _with_comment_counts(
                db,
                [_feed_clip(*by_id[ranked.clip_id], reason=ranked.reason) for ranked in page],
            ),
            viewer_id,
        ),
        total=len(rows),
        personalized=ranking.personalized,
        ranker=ranking.ranker,
        trace=_build_trace(db, viewer_id, viewer, rows, ranking) if explain else None,
    )


def _build_trace(db: Session, viewer_id: UUID, viewer: Viewer, rows, ranking) -> FeedTrace:
    """Per-game view of the ranking: Jev's answers, labels, and rank moves."""
    game_of_clip = {clip.clip_id: clip.game_id for clip, _u, _t, _d, _g in rows}
    info = {}  # game_id -> (title, developer_id, username), newest-first order
    for clip, username, title, _d, _g in rows:
        info.setdefault(clip.game_id, (title, clip.developer_id, username))
    baseline = {gid: i + 1 for i, gid in enumerate(info)}

    ranked_games, reasons = [], {}
    for ranked in ranking.clips:
        gid = game_of_clip[ranked.clip_id]
        if gid not in reasons:
            ranked_games.append(gid)
            reasons[gid] = ranked.reason

    scores = ranking.jev.scores if ranking.jev else {}
    games = []
    for rank, gid in enumerate(ranked_games, start=1):
        title, developer_id, username = info[gid]
        found = scores.get(str(gid))
        reason = reasons[gid]
        if gid in viewer.followed_games:
            bucket = "followed_game"
        elif gid in viewer.saved_games:
            bucket = "saved"
        elif developer_id in viewer.followed_developers:
            bucket = "followed_studio"
        elif reason and reason.startswith("Similar"):
            bucket = "similar"
        else:
            bucket = "other"
        games.append(TraceGame(
            game_id=gid,
            title=title,
            developer_id=developer_id,
            developer_username=username,
            followed=gid in viewer.followed_games,
            rank=rank,
            baseline_rank=baseline[gid],
            bucket=bucket,
            reason=reason,
            score=found.score if found else None,
            level=found.level if found else None,
            level_probabilities=list(found.level_probabilities) if found else [],
            similar=found.similar if found else None,
            closest=found.closest if found else None,
            closest_probabilities=found.closest_probabilities if found else {},
        ))

    studios = {developer_id: username for _t, developer_id, username in info.values()}
    studios.update(viewer.followed_developers)
    studios.pop(viewer_id, None)

    if ranking.ranker == RANKER_JEV:
        source = "cached" if ranking.cached else "live"
    elif ranking.ranker == RANKER_RULES:
        source = "fallback"
    else:
        source = "recency"
    call = ranking.jev
    viewer_username = db.query(User.username).filter(User.user_id == viewer_id).scalar()

    return FeedTrace(
        source=source,
        ranker=ranking.ranker,
        model=call.model if call else None,
        latency_ms=call.latency_ms if call else None,
        decisions=call.decisions if call else None,
        cost_usd=call.cost_usd if call else None,
        fallback_reason=ranking.fallback_reason,
        viewer_username=viewer_username,
        references=ranking.references,
        level_names=jev.LEVEL_NAMES,
        similar_min_probability=SIMILAR_MIN_PROBABILITY,
        similar_min_score=SIMILAR_MIN_SCORE,
        studios=[
            TraceStudio(user_id=uid, username=name, followed=uid in viewer.followed_developers)
            for uid, name in sorted(studios.items(), key=lambda kv: kv[1])
        ],
        games=games,
        generated_at=datetime.now(timezone.utc),
    )


def _load_viewer(db: Session, viewer_id: UUID) -> Viewer:
    """Follows and likes for the feed ranker. An unknown viewer has neither."""
    developers = (
        db.query(User.user_id, User.username)
        .join(UserFollowsUser, UserFollowsUser.followed_id == User.user_id)
        .filter(UserFollowsUser.follower_id == viewer_id)
        .all()
    )
    games = (
        db.query(Game.game_id, Game.title)
        .join(UserFollowsGame, UserFollowsGame.game_id == Game.game_id)
        .filter(UserFollowsGame.user_id == viewer_id)
        .all()
    )
    saved = (
        db.query(Game.game_id, Game.title)
        .join(UsersGameList, UsersGameList.game_id == Game.game_id)
        .filter(UsersGameList.user_id == viewer_id)
        .all()
    )
    liked_rows = (
        db.query(VideoClip.clip_id, VideoClip.game_id, Game.title)
        .join(ClipLike, ClipLike.clip_id == VideoClip.clip_id)
        .join(Game, Game.game_id == VideoClip.game_id)
        .filter(ClipLike.user_id == viewer_id, VideoClip.status == CLIP_STATUS_ACTIVE)
        .all()
    )
    liked_games: dict[UUID, str] = {}
    for _clip_id, game_id, title in liked_rows:
        liked_games.setdefault(game_id, title)
    return Viewer(
        followed_developers={user_id: username for user_id, username in developers},
        followed_games={gid: title for gid, title in games},
        saved_games={gid: title for gid, title in saved},
        liked_clips={clip_id: title for clip_id, _game_id, title in liked_rows},
        liked_games=liked_games,
    )


def _feed_clip(
    clip: VideoClip,
    developer_username: str,
    genre: str | None = None,
    reason: str | None = None,
) -> FeedClipResponse:
    return FeedClipResponse(
        **_clip_response(clip).model_dump(),
        developer_username=developer_username,
        genre=genre,
        recommendation_reason=reason,
    )


def _with_comment_counts(
    db: Session, items: list[FeedClipResponse]
) -> list[FeedClipResponse]:
    """Fill comments_count for one feed page with a single grouped query."""
    counts = count_for_clips(db, (item.clip_id for item in items))
    for item in items:
        item.comments_count = counts.get(item.clip_id, 0)
    return items


def _with_likes(db: Session, items: list[FeedClipResponse], viewer_id: UUID | None):
    """Fill like_count, and liked when the feed knows who is watching."""
    ids = [item.clip_id for item in items]
    counts = like_counts_for_clips(db, ids)
    liked = liked_ids_for_user(db, viewer_id, ids) if viewer_id else set()
    for item in items:
        item.like_count = counts.get(item.clip_id, 0)
        item.liked = item.clip_id in liked
    return items


def _attach_like_counts(db: Session, items: list[VideoClipResponse]) -> list[VideoClipResponse]:
    counts = like_counts_for_clips(db, [item.clip_id for item in items])
    for item in items:
        item.like_count = counts.get(item.clip_id, 0)
    return items


# ---------------------------------------------------------------------------
# POST /videos/upload
# ---------------------------------------------------------------------------

@router.post(
    "/upload",
    response_model=VideoClipResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a gameplay clip",
    description=(
        "Accept a multipart/form-data request containing the MP4 file and "
        "associated metadata.  Validates the file then uploads it to S3 and "
        "persists metadata in PostgreSQL.  "
        "**Requires Developer role** (pass UUID in `X-Developer-Id` header)."
    ),
)
async def upload_clip(
    game_id: UUID = Form(..., description="UUID of the game this clip belongs to."),
    title: str = Form(..., min_length=1, max_length=120, description="Human-readable clip title."),
    file: UploadFile = File(..., description="MP4 file (max 50 MB, max 2 minutes)."),
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
) -> VideoClipResponse:
    """Upload a new gameplay clip for the specified game."""

    # ------------------------------------------------------------------
    # 1. Verify the game exists and belongs to this developer.
    # ------------------------------------------------------------------
    game = (
        db.query(Game)
        .filter(Game.game_id == game_id, Game.developer_id == developer_id)
        .first()
    )
    if game is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                f"Game {game_id} not found or does not belong to your account."
            ),
        )

    if game.approval_status != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Game must be approved before uploading clips.",
        )

    # ------------------------------------------------------------------
    # 2. Validate the uploaded file (MIME, extension, size, duration).
    # ------------------------------------------------------------------
    raw_bytes, duration = await validate_clip(file)
    file_size = len(raw_bytes)

    # ------------------------------------------------------------------
    # 3. Create the DB record first so we have a clip_id for the S3 key.
    #    Use status='uploading' to mark an in-progress upload; update to
    #    'active' only after S3 confirms success.
    # ------------------------------------------------------------------
    clip = VideoClip(
        game_id=game_id,
        developer_id=developer_id,
        title=title.strip(),
        s3_key="pending",            # filled in after S3 upload
        playback_url="pending",      # filled in after S3 upload
        file_size_bytes=file_size,
        duration_seconds=duration,
        status=CLIP_STATUS_UPLOADING,
    )
    db.add(clip)
    db.flush()          # assigns clip.clip_id without committing
    clip_id: UUID = clip.clip_id

    # ------------------------------------------------------------------
    # 4. Upload to S3.
    # ------------------------------------------------------------------
    try:
        s3_key = s3_service.upload_clip(
            file_obj=io.BytesIO(raw_bytes),
            clip_id=clip_id,
            content_length=file_size,
        )
        playback_url = s3_service.generate_playback_url(clip_id)
    except Exception as exc:
        db.rollback()
        logger.error("S3 upload failed for clip %s: %s", clip_id, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to upload clip to storage: {exc}",
        )

    # ------------------------------------------------------------------
    # 5. Finalise the DB record.
    # ------------------------------------------------------------------
    clip.s3_key = s3_key
    clip.playback_url = playback_url
    clip.status = CLIP_STATUS_PENDING_APPROVAL
    db.commit()
    db.refresh(clip)

    logger.info(
        "Clip %s uploaded by developer %s for game %s (%d bytes, %s s)",
        clip_id,
        developer_id,
        game_id,
        file_size,
        duration,
    )

    return _clip_response(clip)


# ---------------------------------------------------------------------------
# GET /videos
# ---------------------------------------------------------------------------

@router.get(
    "",
    response_model=VideoClipListResponse,
    summary="List developer's clips",
    description=(
        "Returns gameplay clips uploaded by the authenticated developer — "
        "including clips pending approval or rejected — optionally filtered "
        "by game.  Excludes uploading (in-flight) and soft-deleted clips.  "
        "**Requires Developer role.**"
    ),
)
def list_clips(
    game_id: UUID | None = None,
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
) -> VideoClipListResponse:
    """Return owned clips (active, pending_approval, rejected) for the developer."""
    query = (
        db.query(VideoClip)
        .filter(
            VideoClip.developer_id == developer_id,
            VideoClip.status.in_(DEV_VISIBLE_CLIP_STATUSES),
        )
    )
    if game_id is not None:
        query = query.filter(VideoClip.game_id == game_id)

    clips = query.order_by(VideoClip.uploaded_at.desc()).all()
    items = _attach_like_counts(db, [_clip_response(c) for c in clips])

    return VideoClipListResponse(
        items=items,
        total=len(clips),
    )


# ---------------------------------------------------------------------------
# GET /videos/{clip_id}
# ---------------------------------------------------------------------------

@router.get(
    "/{clip_id}",
    response_model=VideoClipResponse,
    summary="Get a specific clip",
    description=(
        "Returns metadata and a **fresh** presigned playback URL for one clip.  "
        "The developer must own the clip.  **Requires Developer role.**"
    ),
)
def get_clip(
    clip_id: UUID,
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
) -> VideoClipResponse:
    """Fetch a single clip by ID (developer must be the owner)."""
    clip = _get_owned_clip(db, clip_id, developer_id, exclude_deleted=True)
    return _attach_like_counts(db, [_clip_response(clip, fresh_url=True)])[0]


# ---------------------------------------------------------------------------
# DELETE /videos/{clip_id}  (soft-delete)
# ---------------------------------------------------------------------------

@router.delete(
    "/{clip_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Soft-delete a clip",
    description=(
        "Marks the clip as deleted in the database.  "
        "The S3 object is **not** removed (allows recovery).  "
        "**Requires Developer role.**"
    ),
)
def soft_delete_clip(
    clip_id: UUID,
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
) -> None:
    """Soft-delete a clip (status -> 'deleted').  The S3 object is preserved."""
    clip = _get_owned_clip(db, clip_id, developer_id)

    if clip.status == CLIP_STATUS_DELETED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Clip {clip_id} is already deleted.",
        )

    clip.status = CLIP_STATUS_DELETED
    db.commit()
    logger.info("Clip %s soft-deleted by developer %s", clip_id, developer_id)


# ---------------------------------------------------------------------------
# DELETE /videos/{clip_id}/hard  (hard-delete)
# ---------------------------------------------------------------------------

@router.delete(
    "/{clip_id}/hard",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Permanently delete a clip",
    description=(
        "Removes the clip record from the database **and** deletes the MP4 "
        "object from S3.  This action is irreversible.  "
        "**Requires Developer role.**"
    ),
)
def hard_delete_clip(
    clip_id: UUID,
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
) -> None:
    """Permanently delete a clip from both the database and S3."""
    clip = _get_owned_clip(db, clip_id, developer_id)

    # Delete from S3 first; if this fails we keep the DB row intact.
    try:
        s3_service.delete_clip(clip_id)
    except Exception as exc:
        logger.error("Failed to delete S3 object for clip %s: %s", clip_id, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Storage deletion failed: {exc}",
        )

    db.delete(clip)
    db.commit()
    logger.info("Clip %s hard-deleted by developer %s", clip_id, developer_id)
