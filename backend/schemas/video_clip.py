from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Request bodies
# ---------------------------------------------------------------------------

class VideoClipCreate(BaseModel):
    """
    Metadata submitted alongside the multipart upload form.
    The actual file bytes arrive as an UploadFile; this schema carries
    the developer-provided text fields.
    """

    game_id: UUID = Field(..., description="UUID of the game this clip belongs to.")
    title: str = Field(..., min_length=1, max_length=120, description="Human-readable clip title.")
    # developer_id is resolved from the authenticated session, not from the
    # request body, so it is intentionally absent here.


# ---------------------------------------------------------------------------
# Response bodies
# ---------------------------------------------------------------------------

class VideoClipResponse(BaseModel):
    """
    Returned to the client after a successful upload or list query.
    Never exposes the raw S3 key to the frontend.
    """

    clip_id: UUID
    game_id: UUID
    developer_id: UUID
    title: str
    playback_url: str
    file_size_bytes: int
    duration_seconds: int | None
    status: str
    uploaded_at: datetime

    model_config = {"from_attributes": True}


class VideoClipListResponse(BaseModel):
    """Paginated list of clips for the developer portal."""

    items: list[VideoClipResponse]
    total: int


# ---------------------------------------------------------------------------
# Presigned-upload response (used by the two-step upload flow)
# ---------------------------------------------------------------------------

class PresignedUploadResponse(BaseModel):
    """
    Returned by POST /videos/presign.
    The frontend uses the `upload_url` to PUT the file directly to S3,
    then calls POST /videos/confirm with the `clip_id` to persist metadata.
    """

    clip_id: UUID
    upload_url: str = Field(..., description="AWS S3 presigned PUT URL.")
    fields: dict = Field(
        default_factory=dict,
        description="Extra form fields required for S3 presigned POST (empty for PUT).",
    )


class VideoClipConfirm(BaseModel):
    """
    Sent by the frontend after the S3 PUT completes to finalize the record.
    """

    clip_id: UUID
    game_id: UUID
    title: str = Field(..., min_length=1, max_length=120)
    file_size_bytes: int = Field(..., gt=0)
    duration_seconds: int | None = Field(None, ge=0)
