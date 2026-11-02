"""
Comment threads on clips and posts (flat; nested replies are out of scope).

Endpoints
---------
GET    /videos/{clip_id}/comments   Public thread for an active clip.
POST   /videos/{clip_id}/comments   Add a comment (signed-in user, X-User-Id).
GET    /posts/{post_id}/comments    Public thread for a post.
POST   /posts/{post_id}/comments    Add a comment (signed-in user, X-User-Id).
DELETE /comments/{comment_id}       Delete your own comment.

A new comment notifies the owner of the clip or post (routers/notifications.py),
unless the owner wrote it.

Threads accept ?order=newest|oldest plus limit/offset. Ties on created_at are
broken by comment_id so pages never repeat or skip a comment.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from db.deps import get_db, require_current_user
from models.comment import Comment
from models.developer_profile import DeveloperProfile
from models.post import Post
from models.user import User
from models.video_clip import CLIP_STATUS_ACTIVE, VideoClip
from schemas.comment import (
    CommentAuthor,
    CommentCreate,
    CommentListResponse,
    CommentOrder,
    CommentResponse,
)
from services.notifications import clip_link, notify_comment, post_link

router = APIRouter(tags=["comments"])


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _active_clip_or_404(db: Session, clip_id: UUID) -> VideoClip:
    # Only live clips are public; pending/rejected/deleted ones have no thread.
    clip = (
        db.query(VideoClip)
        .filter(VideoClip.clip_id == clip_id, VideoClip.status == CLIP_STATUS_ACTIVE)
        .first()
    )
    if clip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clip not found.")
    return clip


def _post_or_404(db: Session, post_id: UUID) -> Post:
    post = db.get(Post, post_id)
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    return post


def _to_responses(db: Session, comments: list[Comment]) -> list[CommentResponse]:
    """Attach author info, loading every author in one query (no N+1)."""
    author_ids = {c.author_id for c in comments}
    if not author_ids:
        return []

    rows = (
        db.query(User, DeveloperProfile)
        .outerjoin(DeveloperProfile, DeveloperProfile.user_id == User.user_id)
        .filter(User.user_id.in_(author_ids))
        .all()
    )
    authors = {
        user.user_id: CommentAuthor(
            user_id=user.user_id,
            username=user.username,
            display_name=profile.studio_name if profile else user.username,
            avatar_url=profile.avatar_url if profile else None,
        )
        for user, profile in rows
    }

    return [
        CommentResponse(
            comment_id=c.comment_id,
            clip_id=c.clip_id,
            post_id=c.post_id,
            body=c.body,
            created_at=c.created_at,
            author=authors[c.author_id],
        )
        for c in comments
    ]


def _thread(
    db: Session, target_filter, order: CommentOrder, limit: int, offset: int
) -> CommentListResponse:
    query = db.query(Comment).filter(target_filter)
    total = query.count()
    if order == "newest":
        ordering = (Comment.created_at.desc(), Comment.comment_id.desc())
    else:
        ordering = (Comment.created_at.asc(), Comment.comment_id.asc())
    comments = query.order_by(*ordering).offset(offset).limit(limit).all()
    return CommentListResponse(items=_to_responses(db, comments), total=total, order=order)


def _create(
    db: Session, author: User, payload: CommentCreate, owner_id: UUID, link: str, **target
) -> CommentResponse:
    comment = Comment(author_id=author.user_id, body=payload.body, **target)
    db.add(comment)
    # Flush for comment_id, then commit the comment and its notification together.
    db.flush()
    notify_comment(db, comment, owner_id, link)
    db.commit()
    db.refresh(comment)
    return _to_responses(db, [comment])[0]


ORDER_QUERY = Query("newest", description="newest (default) or oldest first.")
LIMIT_QUERY = Query(20, ge=1, le=100)
OFFSET_QUERY = Query(0, ge=0)


# ---------------------------------------------------------------------------
# Clip threads
# ---------------------------------------------------------------------------

@router.get(
    "/videos/{clip_id}/comments",
    response_model=CommentListResponse,
    summary="List comments on a clip",
)
def list_clip_comments(
    clip_id: UUID,
    order: CommentOrder = ORDER_QUERY,
    limit: int = LIMIT_QUERY,
    offset: int = OFFSET_QUERY,
    db: Session = Depends(get_db),
):
    _active_clip_or_404(db, clip_id)
    return _thread(db, Comment.clip_id == clip_id, order, limit, offset)


@router.post(
    "/videos/{clip_id}/comments",
    response_model=CommentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Comment on a clip",
)
def create_clip_comment(
    clip_id: UUID,
    payload: CommentCreate,
    user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
):
    clip = _active_clip_or_404(db, clip_id)
    return _create(db, user, payload, clip.developer_id, clip_link(clip), clip_id=clip_id)


# ---------------------------------------------------------------------------
# Post threads
# ---------------------------------------------------------------------------

@router.get(
    "/posts/{post_id}/comments",
    response_model=CommentListResponse,
    summary="List comments on a post",
)
def list_post_comments(
    post_id: UUID,
    order: CommentOrder = ORDER_QUERY,
    limit: int = LIMIT_QUERY,
    offset: int = OFFSET_QUERY,
    db: Session = Depends(get_db),
):
    _post_or_404(db, post_id)
    return _thread(db, Comment.post_id == post_id, order, limit, offset)


@router.post(
    "/posts/{post_id}/comments",
    response_model=CommentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Comment on a post",
)
def create_post_comment(
    post_id: UUID,
    payload: CommentCreate,
    user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
):
    post = _post_or_404(db, post_id)
    return _create(db, user, payload, post.developer_id, post_link(post), post_id=post_id)


# ---------------------------------------------------------------------------
# Delete
# ---------------------------------------------------------------------------

@router.delete(
    "/comments/{comment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete your own comment",
)
def delete_comment(
    comment_id: UUID,
    user: User = Depends(require_current_user),
    db: Session = Depends(get_db),
):
    comment = db.get(Comment, comment_id)
    if comment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found.")
    if comment.author_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own comments.",
        )
    db.delete(comment)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
