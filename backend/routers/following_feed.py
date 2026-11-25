"""
/feed/following — clips and posts from the developers you follow.

Endpoints
---------
GET /feed/following   Signed-in only. Newest first, clips and posts merged.

The viewer is the user in the Bearer token (401 without one). Only active
clips count, the same rule as the public clip feed.
"""

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from db.deps import get_current_user, get_db
from models.follows import UserFollowsUser
from models.game import Game
from models.post import Post
from models.user import User
from models.video_clip import CLIP_STATUS_ACTIVE, VideoClip
from routers.posts import _to_responses as post_responses
from routers.videos import _feed_clip, _with_comment_counts, _with_likes
from schemas.following_feed import FollowingFeedItem, FollowingFeedResponse

router = APIRouter(prefix="/feed", tags=["feed"])


def _aware(value: datetime) -> datetime:
    """Clip upload times are stored without a zone (UTC); posts have one.
    Give both an offset so they sort together and the API is unambiguous."""
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


@router.get(
    "/following",
    response_model=FollowingFeedResponse,
    summary="Clips and posts from developers you follow",
)
def following_feed(
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FollowingFeedResponse:
    viewer_id = current_user.user_id
    followed_ids = db.query(UserFollowsUser.followed_id).filter(
        UserFollowsUser.follower_id == viewer_id
    )
    following_count = followed_ids.count()
    if following_count == 0:
        return FollowingFeedResponse(items=[], total=0, following_count=0)

    clip_query = (
        db.query(VideoClip, User.username, Game.genre)
        .join(User, User.user_id == VideoClip.developer_id)
        .join(Game, Game.game_id == VideoClip.game_id)
        .filter(
            VideoClip.developer_id.in_(followed_ids.scalar_subquery()),
            VideoClip.status == CLIP_STATUS_ACTIVE,
        )
    )
    post_query = db.query(Post).filter(Post.developer_id.in_(followed_ids.scalar_subquery()))
    total = clip_query.count() + post_query.count()

    # Any item on this page is among the newest (offset + limit) of its own
    # kind, so loading that many of each and merging is enough.
    window = offset + limit
    clip_rows = (
        clip_query.order_by(VideoClip.uploaded_at.desc(), VideoClip.clip_id.desc())
        .limit(window)
        .all()
    )
    posts = post_query.order_by(Post.created_at.desc(), Post.post_id.desc()).limit(window).all()

    merged = [
        ("clip", _aware(clip.uploaded_at), str(clip.clip_id), (clip, username, genre))
        for clip, username, genre in clip_rows
    ] + [("post", _aware(post.created_at), str(post.post_id), post) for post in posts]
    # Newest first; the id keeps the order stable when timestamps tie.
    merged.sort(key=lambda entry: (entry[1], entry[2]), reverse=True)
    page = merged[offset:window]

    # Build response objects for the page only, with batched counts.
    clips = _with_likes(
        db,
        _with_comment_counts(db, [_feed_clip(*row) for kind, _, _, row in page if kind == "clip"]),
        viewer_id,
    )
    clips_by_id = {clip.clip_id: clip for clip in clips}
    posts_by_id = {
        p.post_id: p for p in post_responses(db, [row for kind, _, _, row in page if kind == "post"])
    }

    items = []
    for kind, published_at, _, row in page:
        if kind == "clip":
            item = FollowingFeedItem(
                kind="clip", published_at=published_at, clip=clips_by_id[row[0].clip_id]
            )
        else:
            item = FollowingFeedItem(
                kind="post", published_at=published_at, post=posts_by_id[row.post_id]
            )
        items.append(item)

    return FollowingFeedResponse(items=items, total=total, following_count=following_count)
