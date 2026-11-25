"""Create in-app notifications for social actions.

The helpers only add rows to the session; the caller commits them together
with the follow, comment or post, so a notification never exists without its
action.
"""

from uuid import UUID

from sqlalchemy.orm import Session

from models.comment import Comment
from models.follows import UserFollowsUser
from models.notification import (
    NOTIFICATION_TYPE_COMMENT,
    NOTIFICATION_TYPE_FOLLOW,
    NOTIFICATION_TYPE_POST,
    Notification,
)
from models.post import Post
from models.user import User
from models.video_clip import VideoClip


def profile_link(username: str) -> str:
    return f"/user/{username}"


def clip_link(clip: VideoClip) -> str:
    return f"/game/{clip.game_id}?clip={clip.clip_id}"


def post_link(post: Post) -> str:
    return f"/post/{post.post_id}"


def _add(db: Session, recipient_id: UUID, actor_id: UUID, **fields) -> Notification | None:
    # Nobody is notified about their own actions.
    if recipient_id == actor_id:
        return None
    notification = Notification(recipient_id=recipient_id, actor_id=actor_id, **fields)
    db.add(notification)
    return notification


def notify_follow(db: Session, follower: User, followed_id: UUID) -> Notification | None:
    """One notification per follower: unfollowing and following again replaces
    the old notice instead of piling up duplicates."""
    db.query(Notification).filter(
        Notification.recipient_id == followed_id,
        Notification.actor_id == follower.user_id,
        Notification.type == NOTIFICATION_TYPE_FOLLOW,
    ).delete(synchronize_session=False)
    return _add(
        db,
        followed_id,
        follower.user_id,
        type=NOTIFICATION_TYPE_FOLLOW,
        link=profile_link(follower.username),
    )


def notify_comment(db: Session, comment: Comment, owner_id: UUID, link: str) -> Notification | None:
    """Tell the owner of a clip or post about a new comment on it.

    `comment` must already be flushed so it has a comment_id.
    """
    return _add(
        db,
        owner_id,
        comment.author_id,
        type=NOTIFICATION_TYPE_COMMENT,
        link=link,
        comment_id=comment.comment_id,
    )


def notify_new_post(db: Session, post: Post) -> list[Notification]:
    """Tell every follower of the post's author about the new post.

    `post` must already be flushed so it has a post_id. One row per follower,
    added in bulk; the author never follows themselves, so is never notified.
    """
    follower_ids = [
        row[0]
        for row in db.query(UserFollowsUser.follower_id).filter(
            UserFollowsUser.followed_id == post.developer_id
        )
    ]
    notifications = [
        Notification(
            recipient_id=follower_id,
            actor_id=post.developer_id,
            type=NOTIFICATION_TYPE_POST,
            link=post_link(post),
            post_id=post.post_id,
        )
        for follower_id in follower_ids
        if follower_id != post.developer_id
    ]
    db.add_all(notifications)
    return notifications
