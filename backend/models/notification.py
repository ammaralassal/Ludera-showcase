import uuid

from sqlalchemy import Boolean, CheckConstraint, Column, ForeignKey, Index, String, Text, TIMESTAMP
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import false, func

from db.base import Base

NOTIFICATION_TYPE_FOLLOW = "follow"
NOTIFICATION_TYPE_COMMENT = "comment"
NOTIFICATION_TYPE_POST = "post"


class Notification(Base):
    """An in-app notice that `actor` did something to `recipient`.

    `link` is the frontend path the notification opens (a profile, a clip on
    its game page, or a post). Comment notifications also keep `comment_id`,
    and new-post notifications keep `post_id`, so deleting the comment or the
    post deletes its notifications with it.
    """

    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint(
            "type IN ('follow', 'comment', 'post')",
            name="ck_notifications_type",
        ),
        # The bell list (newest first) and the unread badge count.
        Index("ix_notifications_recipient_created", "recipient_id", "created_at"),
        Index("ix_notifications_recipient_read", "recipient_id", "is_read"),
    )

    notification_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    recipient_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    actor_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    type = Column(String(20), nullable=False, comment="follow | comment | post")
    link = Column(Text, nullable=False, comment="Frontend path to the target.")
    comment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("comments.comment_id", ondelete="CASCADE"),
        nullable=True,
    )
    post_id = Column(
        UUID(as_uuid=True),
        ForeignKey("posts.post_id", ondelete="CASCADE"),
        nullable=True,
    )
    is_read = Column(Boolean, nullable=False, default=False, server_default=false())
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now(), nullable=False)
