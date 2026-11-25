from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel

from schemas.post import PostResponse
from schemas.video_clip import FeedClipResponse

# Keep in sync with frontend/lib/followingFeedApi.ts
FollowingFeedKind = Literal["clip", "post"]


class FollowingFeedItem(BaseModel):
    """One clip or one post. Exactly one of `clip` / `post` is set, matching `kind`."""

    kind: FollowingFeedKind
    # Upload time of a clip or publish time of a post, always with an offset.
    published_at: datetime
    clip: Optional[FeedClipResponse] = None
    post: Optional[PostResponse] = None


class FollowingFeedResponse(BaseModel):
    items: list[FollowingFeedItem]
    total: int
    # How many developers the viewer follows: 0 means "show the empty state
    # that points to discovery", not "they have posted nothing yet".
    following_count: int
