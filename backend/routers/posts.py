"""
/posts — studio posts for the mixed /feed and the game page Posts tab.

Endpoints
---------
GET    /posts/feed        Public, newest first. Optional ?developer_id= filter.
GET    /posts/{post_id}   Public single post (notification links).
POST   /posts             Create a post (Developer role). Notifies every follower.
DELETE /posts/{post_id}   Delete one of your own posts.

comments_count comes from the comments table (routers/comments.py). Posts
have no likes or polls; the API never returns counts it does not store.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from db.deps import get_db
from models.developer_profile import DeveloperProfile
from models.post import Post
from models.user import User
from routers.games import require_developer
from schemas.post import PostAuthor, PostCreate, PostListResponse, PostResponse
from services.comments import count_for_posts
from services.notifications import notify_new_post

router = APIRouter(prefix="/posts", tags=["posts"])


def _to_responses(db: Session, posts: list[Post]) -> list[PostResponse]:
    """Attach author info, loading every author in one query (no N+1)."""
    developer_ids = {p.developer_id for p in posts}
    if not developer_ids:
        return []

    rows = (
        db.query(User, DeveloperProfile)
        .outerjoin(DeveloperProfile, DeveloperProfile.user_id == User.user_id)
        .filter(User.user_id.in_(developer_ids))
        .all()
    )
    authors = {
        user.user_id: PostAuthor(
            user_id=user.user_id,
            username=user.username,
            studio_name=profile.studio_name if profile else user.username,
            avatar_url=profile.avatar_url if profile else None,
        )
        for user, profile in rows
    }
    comment_counts = count_for_posts(db, (p.post_id for p in posts))

    return [
        PostResponse(
            post_id=p.post_id,
            body=p.body,
            media_url=p.media_url,
            media_type=p.media_type,
            published_at=p.created_at,
            updated_at=p.updated_at,
            comments_count=comment_counts.get(p.post_id, 0),
            author=authors[p.developer_id],
        )
        for p in posts
    ]


@router.get("/feed", response_model=PostListResponse, summary="Public post feed")
def get_post_feed(
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    developer_id: UUID | None = Query(
        None, description="Only posts by this developer (game page Posts tab)."
    ),
    db: Session = Depends(get_db),
):
    query = db.query(Post)
    if developer_id is not None:
        query = query.filter(Post.developer_id == developer_id)

    total = query.count()
    posts = (
        query.order_by(Post.created_at.desc(), Post.post_id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return PostListResponse(items=_to_responses(db, posts), total=total)


@router.get("/{post_id}", response_model=PostResponse, summary="Get one post")
def get_post(post_id: UUID, db: Session = Depends(get_db)):
    """Public single post, for links from notifications."""
    post = db.get(Post, post_id)
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    return _to_responses(db, [post])[0]


@router.post(
    "",
    response_model=PostResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a post",
)
def create_post(
    payload: PostCreate,
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
):
    post = Post(developer_id=developer_id, **payload.model_dump())
    db.add(post)
    # Flush for post_id, then commit the post and its notifications together.
    db.flush()
    notify_new_post(db, post)
    db.commit()
    db.refresh(post)
    return _to_responses(db, [post])[0]


@router.delete(
    "/{post_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete one of your posts",
)
def delete_post(
    post_id: UUID,
    developer_id: UUID = Depends(require_developer),
    db: Session = Depends(get_db),
):
    post = (
        db.query(Post)
        .filter(Post.post_id == post_id, Post.developer_id == developer_id)
        .first()
    )
    # Same 404 for "missing" and "someone else's" so ids can't be probed.
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    db.delete(post)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
