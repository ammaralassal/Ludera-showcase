/**
 * clipLikesApi.ts
 *
 * Like and unlike a gameplay clip, and list the signed-in gamer's likes
 * (backend/routers/likes.py).
 */

import { authHeaders, handleUnauthorized } from "./auth";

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

async function send(clipId: string, method: "PUT" | "DELETE"): Promise<ClipLikeState> {
  const res = await fetch(`${API_BASE}/videos/${encodeURIComponent(clipId)}/like`, {
    method,
    headers: authHeaders(),
  });
  if (res.ok) return res.json() as Promise<ClipLikeState>;
  if (res.status === 401) {
    handleUnauthorized();
    throw new NotSignedInError("Sign in to like this clip.");
  }
  const fallback = method === "PUT" ? "Couldn't like that clip" : "Couldn't unlike that clip";
  throw new Error(await errorMessage(res, fallback));
}

export function likeClip(clipId: string): Promise<ClipLikeState> {
  return send(clipId, "PUT");
}

export function unlikeClip(clipId: string): Promise<ClipLikeState> {
  return send(clipId, "DELETE");
}

export async function listLikedClips(): Promise<LikedClipList> {
  const res = await fetch(`${API_BASE}/me/likes`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  if (res.ok) return res.json() as Promise<LikedClipList>;
  if (res.status === 401) {
    handleUnauthorized();
    throw new NotSignedInError("Sign in to see your likes.");
  }
  throw new Error(await errorMessage(res, "Couldn't load liked clips"));
}
