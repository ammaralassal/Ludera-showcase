import uuid
from sqlalchemy import Column, String, Text, TIMESTAMP, ForeignKey, BigInteger, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from db.base import Base

# Clip status constants
CLIP_STATUS_UPLOADING = "uploading"
CLIP_STATUS_ACTIVE = "active"
CLIP_STATUS_DELETED = "deleted"
CLIP_STATUS_PENDING_APPROVAL = "pending_approval"
CLIP_STATUS_REJECTED = "rejected"


class VideoClip(Base):


    __tablename__ = "video_clips"

    clip_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        comment="Unique identifier for the clip (used as the S3 object key prefix).",
    )
    game_id = Column(
        UUID(as_uuid=True),
        ForeignKey("games.game_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        comment="The game this clip belongs to.",
    )
    developer_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        comment="The developer who uploaded the clip.",
    )

    
    title = Column(String(120), nullable=False)

    s3_key = Column(Text, nullable=False, unique=True)

    playback_url = Column(Text, nullable=False)

    file_size_bytes = Column(BigInteger, nullable=False, comment="Raw file size in bytes.")
    duration_seconds = Column(
        Integer,
        nullable=True,
        comment="Clip duration extracted server-side via ffprobe.",
    )
    
    status = Column(
        String(20),
        nullable=False,
        default="active",
        comment="uploading | active | pending_approval | rejected | deleted",
    )
    rejection_reason = Column(Text, nullable=True)
    uploaded_at = Column(TIMESTAMP, server_default=func.now(), nullable=False)
