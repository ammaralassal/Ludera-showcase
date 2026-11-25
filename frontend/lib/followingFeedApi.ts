/**
 * followingFeedApi.ts
 *
 * Typed client for GET /feed/following (backend/routers/following_feed.py):
 * clips and posts from the developers the signed-in user follows, newest first.
 */

import { authHeaders } from "./auth";
import type { Post } from "./postsApi";
import type { FeedClip } from "./videosApi";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// ─── Types (mirror backend/schemas/following_feed.py) ────────────────────────

export type FollowingFeedItem =
  | { kind: "clip"; published_at: string; clip: FeedClip; post: null }
  | { kind: "post"; published_at: string; clip: null; post: Post };

export interface FollowingFeedResponse {
  items: FollowingFeedItem[];
  total: number;
  /** 0 means the viewer follows nobody yet: show the discovery empty state */
  following_count: number;
}

/** Thrown when the API says the caller isn't signed in (401). */
export class FollowingFeedSignedOutError extends Error {}

// ─── API ──────────────────────────────────────────────────────────────────────

export async function fetchFollowingFeed(
  limit = 20,
  offset = 0,
): Promise<FollowingFeedResponse> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  const res = await fetch(`${API_BASE}/feed/following?${params}`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  if (res.status === 401) {
    throw new FollowingFeedSignedOutError("Sign in to see who you follow.");
  }
  if (!res.ok) throw new Error(`Failed to load the Following feed (${res.status})`);
  return res.json() as Promise<FollowingFeedResponse>;
}
