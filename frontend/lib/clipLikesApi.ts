/**
 * clipLikesApi.ts
 *
 * Like and unlike a gameplay clip, and list the signed-in gamer's likes
 * (backend/routers/likes.py).
 *
 * Auth note: the signed-in user is the X-User-Id header, read from
 * localStorage ("currentUserId"). Replace with a Bearer token once
 * authentication is implemented. The backend reads that header in
 * require_current_user.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class NotSignedInError extends Error {}

export interface ClipLikeState {
  clip_id: string;
  liked: boolean;
  like_count: number;
}

export interface LikedClip {
  clip_id: string;
  game_id: string;
  title: string;
  playback_url: string;
  game_title: string;
  developer_username: string;
  like_count: number;
  liked_at: string;
}

export interface LikedClipList {
  items: LikedClip[];
  total: number;
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null);
  if (typeof body?.detail === "string") return body.detail;
  return `${fallback} (${res.status})`;
}

async function send(clipId: string, userId: string, method: "PUT" | "DELETE"): Promise<ClipLikeState> {
  const res = await fetch(`${API_BASE}/videos/${encodeURIComponent(clipId)}/like`, {
    method,
    headers: { "X-User-Id": userId },
  });
  if (res.ok) return res.json() as Promise<ClipLikeState>;
  if (res.status === 401) throw new NotSignedInError("Sign in to like this clip.");
  const fallback = method === "PUT" ? "Couldn't like that clip" : "Couldn't unlike that clip";
  throw new Error(await errorMessage(res, fallback));
}

export function likeClip(clipId: string, userId: string): Promise<ClipLikeState> {
  return send(clipId, userId, "PUT");
}

export function unlikeClip(clipId: string, userId: string): Promise<ClipLikeState> {
  return send(clipId, userId, "DELETE");
}

export async function listLikedClips(userId: string): Promise<LikedClipList> {
  const res = await fetch(`${API_BASE}/me/likes`, {
    headers: { "X-User-Id": userId },
    cache: "no-store",
  });
  if (res.ok) return res.json() as Promise<LikedClipList>;
  if (res.status === 401) throw new NotSignedInError("Sign in to see your likes.");
  throw new Error(await errorMessage(res, "Couldn't load liked clips"));
}
