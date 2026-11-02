/**
 * postsApi.ts
 *
 * Typed client for the /posts FastAPI endpoints (backend/routers/posts.py).
 *
 * Auth note: creating and deleting posts identify the developer via the
 * `X-Developer-Id` header, the same demo-auth pattern as videosApi.ts.
 * Replace with a Bearer token once authentication is implemented.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// ─── Types (mirror backend/schemas/post.py) ───────────────────────────────────

/** Images only for now; keep in sync with PostMediaType in the backend. */
export type PostMediaType = "image";

export const POST_BODY_MAX_LENGTH = 2000;

export interface PostAuthor {
  user_id: string;
  studio_name: string; // display name shown on the card
  username: string; // @handle
  avatar_url: string | null;
}

export interface Post {
  post_id: string;
  body: string;
  media_url: string | null;
  media_type: PostMediaType | null;
  /** ISO 8601 timestamp with offset, used to merge posts into the video feed */
  published_at: string;
  updated_at: string;
  /** Live count from the comments table */
  comments_count: number;
  author: PostAuthor;
}

export interface PostListResponse {
  items: Post[];
  total: number;
}

export interface PostCreateInput {
  body: string;
  /** Optional image URL; blank or null means a text-only post */
  media_url: string | null;
}

export type PostField = keyof PostCreateInput | "media_type";
export type PostFieldErrors = Partial<Record<PostField, string>>;

export class PostSaveError extends Error {
  constructor(
    message: string,
    public fieldErrors: PostFieldErrors = {},
  ) {
    super(message);
  }
}

// ─── API helpers ──────────────────────────────────────────────────────────────

/**
 * Fetch the public post feed, newest first.
 * Pass `developerId` to get only that studio's posts (game page Posts tab).
 */
export async function fetchPostFeed(
  limit = 20,
  offset = 0,
  options: { developerId?: string } = {},
): Promise<Post[]> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (options.developerId) params.set("developer_id", options.developerId);

  const res = await fetch(`${API_BASE}/posts/feed?${params}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Failed to load posts (${res.status})`);
  const data = (await res.json()) as PostListResponse;
  return data.items;
}

/** Fetch one post (the page a comment notification links to). Null on 404. */
export async function getPost(postId: string): Promise<Post | null> {
  const res = await fetch(`${API_BASE}/posts/${encodeURIComponent(postId)}`, {
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to load post (${res.status})`);
  return res.json() as Promise<Post>;
}

export async function createPost(
  developerId: string,
  input: PostCreateInput,
): Promise<Post> {
  const res = await fetch(`${API_BASE}/posts`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Developer-Id": developerId,
    },
    body: JSON.stringify(input),
  });
  if (res.ok) return res.json() as Promise<Post>;

  const body = await res.json().catch(() => null);

  // FastAPI validation errors: { detail: [{ loc: ["body", "media_url"], msg }] }
  if (res.status === 422 && Array.isArray(body?.detail)) {
    const fieldErrors: PostFieldErrors = {};
    for (const issue of body.detail) {
      const field = issue?.loc?.[issue.loc.length - 1] as PostField;
      if (field && !fieldErrors[field]) {
        fieldErrors[field] = String(issue.msg).replace(/^Value error, /, "");
      }
    }
    throw new PostSaveError("Please fix the highlighted fields.", fieldErrors);
  }

  throw new PostSaveError(
    typeof body?.detail === "string"
      ? body.detail
      : `Failed to publish post (${res.status})`,
  );
}

export async function deletePost(
  developerId: string,
  postId: string,
): Promise<void> {
  const res = await fetch(`${API_BASE}/posts/${encodeURIComponent(postId)}`, {
    method: "DELETE",
    headers: { "X-Developer-Id": developerId },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(
      typeof body?.detail === "string"
        ? body.detail
        : `Failed to delete post (${res.status})`,
    );
  }
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

/**
 * Format an ISO 8601 timestamp as a human-readable relative time string.
 * e.g. "3m ago", "2h ago", "4d ago"
 */
export function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
