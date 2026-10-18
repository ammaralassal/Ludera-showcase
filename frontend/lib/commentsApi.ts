/**
 * commentsApi.ts
 *
 * Typed client for comment threads on clips and posts
 * (backend/routers/comments.py).
 *
 * Auth note: posting and deleting identify the signed-in user via the
 * `X-User-Id` header, read from localStorage ("currentUserId"). Replace with a
 * Bearer token once authentication is implemented.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// ─── Types (mirror backend/schemas/comment.py) ────────────────────────────────

export const COMMENT_BODY_MAX_LENGTH = 1000;

export type CommentOrder = "newest" | "oldest";

/** What a thread hangs off: a gameplay clip or a studio post. */
export type CommentTarget = { kind: "clip" | "post"; id: string };

export interface CommentAuthor {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface Comment {
  comment_id: string;
  clip_id: string | null;
  post_id: string | null;
  body: string;
  /** ISO 8601 timestamp with offset */
  created_at: string;
  author: CommentAuthor;
}

export interface CommentListResponse {
  items: Comment[];
  total: number;
  order: CommentOrder;
}

/** Thrown when the API says the caller isn't signed in (401). */
export class NotSignedInError extends Error {}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function threadUrl(target: CommentTarget): string {
  const prefix = target.kind === "clip" ? "videos" : "posts";
  return `${API_BASE}/${prefix}/${encodeURIComponent(target.id)}/comments`;
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null);
  if (typeof body?.detail === "string") return body.detail;
  // FastAPI validation errors: { detail: [{ loc: ["body", "body"], msg }] }
  if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
    return String(body.detail[0].msg).replace(/^Value error, /, "");
  }
  return `${fallback} (${res.status})`;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export async function listComments(
  target: CommentTarget,
  options: { order?: CommentOrder; limit?: number; offset?: number } = {},
): Promise<CommentListResponse> {
  const params = new URLSearchParams({
    order: options.order ?? "newest",
    limit: String(options.limit ?? 20),
    offset: String(options.offset ?? 0),
  });
  const res = await fetch(`${threadUrl(target)}?${params}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await errorMessage(res, "Failed to load comments"));
  return res.json() as Promise<CommentListResponse>;
}

export async function createComment(
  target: CommentTarget,
  userId: string,
  body: string,
): Promise<Comment> {
  const res = await fetch(threadUrl(target), {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-User-Id": userId },
    body: JSON.stringify({ body }),
  });
  if (res.ok) return res.json() as Promise<Comment>;
  if (res.status === 401) throw new NotSignedInError("Sign in to comment.");
  throw new Error(await errorMessage(res, "Failed to post comment"));
}

export async function deleteComment(userId: string, commentId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/comments/${encodeURIComponent(commentId)}`, {
    method: "DELETE",
    headers: { "X-User-Id": userId },
  });
  if (res.ok) return;
  if (res.status === 401) throw new NotSignedInError("Sign in to delete comments.");
  throw new Error(await errorMessage(res, "Failed to delete comment"));
}
