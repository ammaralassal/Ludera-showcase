/**
 * videosApi.ts
 *
 * Thin typed client for the /videos FastAPI endpoints.
 *
 * Auth note
 * ---------
 * Until JWT middleware is wired up the API identifies callers via the
 * `X-Developer-Id` header.  The helper `withDeveloper()` reads the
 * developer UUID from `localStorage` (key: "developer_id") so the portal
 * page can set it once and every subsequent call will include it.
 *
 * Replace the `X-Developer-Id` approach with a Bearer token header once
 * authentication is implemented.
 */

import type { Genre } from "./genres";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// ─── Types (mirrors backend Pydantic schemas) ────────────────────────────────

export interface VideoClip {
  clip_id: string;
  game_id: string;
  developer_id: string;
  title: string;
  playback_url: string;
  file_size_bytes: number;
  duration_seconds: number | null;
  status: string;
  rejection_reason: string | null;
  uploaded_at: string;
  like_count: number;
  liked: boolean;
}

export interface VideoClipListResponse {
  items: VideoClip[];
  total: number;
}

/** Public feed clip. Reason is set only when the feed was personalized. */
export interface FeedClip extends VideoClip {
  developer_username: string | null;
  /** Genre of the clip's game; null for games created before genres existed */
  genre: string | null;
  recommendation_reason: string | null;
  /** Live count from the comments table */
  comments_count: number;
}

/** Which ranker produced the feed (see backend/services/recommendations.py). */
export type FeedRanker = "jev" | "rules" | "recency" | "watch";

export interface FeedListResponse {
  items: FeedClip[];
  total: number;
  personalized: boolean;
  ranker: FeedRanker;
  /** Present when requested with `explain` (the Jev demo drawer) */
  trace: FeedTrace | null;
}

/** Why a game sits where it does in the ranked feed */
export type TraceBucket = "followed_game" | "saved" | "followed_studio" | "similar" | "other";

export interface TraceGame {
  game_id: string;
  title: string;
  developer_id: string;
  developer_username: string;
  followed: boolean;
  rank: number;
  baseline_rank: number;
  bucket: TraceBucket;
  reason: string | null;
  score: number | null;
  level: number | null;
  level_probabilities: number[];
  similar: number | null;
  closest: string | null;
  closest_probabilities: Record<string, number>;
}

export interface TraceStudio {
  user_id: string;
  username: string;
  followed: boolean;
}

export interface FeedTrace {
  source: "live" | "cached" | "fallback" | "recency";
  ranker: FeedRanker;
  model: string | null;
  latency_ms: number | null;
  decisions: number | null;
  cost_usd: number | null;
  fallback_reason: string | null;
  viewer_username: string | null;
  references: string[];
  level_names: string[];
  similar_min_probability: number;
  similar_min_score: number;
  studios: TraceStudio[];
  games: TraceGame[];
  generated_at: string;
}

export interface FeedOptions {
  /** Include a ranking trace */
  explain?: boolean;
  /** Skip the backend's Jev cache (a live call) */
  fresh?: boolean;
  /** Only clips of games in this genre */
  genre?: Genre;
}

export interface UploadProgress {
  /** 0–100 percentage */
  percent: number;
  /** Human-readable status label */
  label: string;
}

// ─── Header builder ──────────────────────────────────────────────────────────

function authHeaders(developerId: string): Record<string, string> {
  return {
    "X-Developer-Id": developerId,
  };
}

// ─── API helpers ─────────────────────────────────────────────────────────────

/**
 * Upload a gameplay clip to the backend.
 *
 * Uses `XMLHttpRequest` instead of `fetch` so we can report real upload
 * progress to the UI via `onProgress`.
 */
export async function uploadClip(
  developerId: string,
  gameId: string,
  title: string,
  file: File,
  onProgress?: (p: UploadProgress) => void
): Promise<VideoClip> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("game_id", gameId);
    formData.append("title", title);
    formData.append("file", file, file.name);

    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress({
          percent: Math.round((e.loaded / e.total) * 100),
          label: `Uploading… ${Math.round((e.loaded / e.total) * 100)}%`,
        });
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status === 201) {
        try {
          resolve(JSON.parse(xhr.responseText) as VideoClip);
        } catch {
          reject(new Error("Invalid JSON response from server."));
        }
      } else {
        let detail = `Server returned ${xhr.status}`;
        try {
          const body = JSON.parse(xhr.responseText);
          if (body?.detail) detail = String(body.detail);
        } catch {
          // Use the default detail message
        }
        reject(new Error(detail));
      }
    });

    xhr.addEventListener("error", () => reject(new Error("Network error during upload.")));
    xhr.addEventListener("abort", () => reject(new Error("Upload was aborted.")));

    xhr.open("POST", `${API_BASE}/videos/upload`);
    // Set auth header; Content-Type is intentionally omitted so the browser
    // sets the correct multipart boundary automatically.
    xhr.setRequestHeader("X-Developer-Id", developerId);
    xhr.send(formData);
  });
}

/**
 * Fetch all active clips for the authenticated developer.
 * Optionally filter by `gameId`.
 */
export async function listClips(
  developerId: string,
  gameId?: string
): Promise<VideoClipListResponse> {
  const url = new URL(`${API_BASE}/videos`);
  if (gameId) url.searchParams.set("game_id", gameId);

  const res = await fetch(url.toString(), {
    headers: authHeaders(developerId),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to load clips (${res.status})`);
  }

  return res.json() as Promise<VideoClipListResponse>;
}

/**
 * Fetch a single clip by ID (returns a fresh presigned playback URL).
 */
export async function getClip(developerId: string, clipId: string): Promise<VideoClip> {
  const res = await fetch(`${API_BASE}/videos/${clipId}`, {
    headers: authHeaders(developerId),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to load clip (${res.status})`);
  }

  return res.json() as Promise<VideoClip>;
}

/**
 * Soft-delete a clip (marks it as deleted; S3 object is preserved).
 */
export async function deleteClip(developerId: string, clipId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/videos/${clipId}`, {
    method: "DELETE",
    headers: authHeaders(developerId),
  });

  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to delete clip (${res.status})`);
  }
}

/**
 * Fetch the public video feed (all active clips, no auth required).
 * Pass `viewerId` to get it ranked for that user (CAP-45).
 */
export async function fetchFeed(
  limit = 20,
  offset = 0,
  gameId?: string,
  viewerId?: string,
  options: FeedOptions = {},
): Promise<FeedListResponse> {
  const url = new URL(`${API_BASE}/videos/feed`);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("offset", String(offset));
  if (gameId) url.searchParams.set("game_id", gameId);
  if (viewerId) url.searchParams.set("viewer_id", viewerId);
  if (options.explain) url.searchParams.set("explain", "true");
  if (options.fresh) url.searchParams.set("fresh", "true");
  if (options.genre) url.searchParams.set("genre", options.genre);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Failed to load feed (${res.status})`);
  return res.json() as Promise<FeedListResponse>;
}

/**
 * Personalized feed with a safety net: if the ranked request fails (bad
 * viewer id, backend error), retry as the plain newest-first feed.
 */
export async function fetchFeedForViewer(
  viewerId: string | null,
  limit = 20,
  offset = 0,
  options: FeedOptions = {},
): Promise<FeedListResponse> {
  const plain = { genre: options.genre };
  if (!viewerId) return fetchFeed(limit, offset, undefined, undefined, plain);
  try {
    return await fetchFeed(limit, offset, undefined, viewerId, options);
  } catch {
    return fetchFeed(limit, offset, undefined, undefined, plain);
  }
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
