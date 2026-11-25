/**
 * notificationsApi.ts
 *
 * Typed client for in-app notifications (backend/routers/notifications.py).
 *
 * Every call sends the signed-in user's JWT (`authHeaders()`); the backend
 * takes the user from the token only, and answers 403 for another user's id.
 */

import { authHeaders, handleUnauthorized } from "./auth";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// ─── Types (mirror backend/schemas/notification.py) ──────────────────────────

export type NotificationType = "follow" | "comment" | "post";
export type NotificationTargetKind = "profile" | "clip" | "post";

export interface NotificationActor {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface AppNotification {
  notification_id: string;
  type: NotificationType;
  target_kind: NotificationTargetKind;
  /** Frontend path to open, e.g. "/user/alice" or "/post/<id>" */
  link: string;
  is_read: boolean;
  /** ISO 8601 timestamp with offset */
  created_at: string;
  actor: NotificationActor;
  comment_preview: string | null;
}

export interface NotificationListResponse {
  items: AppNotification[];
  total: number;
  unread_count: number;
}

/** Thrown when the API says the caller isn't signed in (401). */
export class NotSignedInError extends Error {}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function userUrl(userId: string, path = ""): string {
  return `${API_BASE}/users/${encodeURIComponent(userId)}/notifications${path}`;
}

async function check(res: Response, fallback: string): Promise<void> {
  if (res.ok) return;
  if (res.status === 401) {
    handleUnauthorized();
    throw new NotSignedInError("Sign in to see notifications.");
  }
  const body = await res.json().catch(() => null);
  throw new Error(typeof body?.detail === "string" ? body.detail : `${fallback} (${res.status})`);
}

/** One line of text for a notification, e.g. "Alice commented on your clip". */
export function describeNotification(n: AppNotification): string {
  if (n.type === "follow") return `${n.actor.display_name} started following you`;
  if (n.type === "post") return `${n.actor.display_name} published a new post`;
  const what = n.target_kind === "clip" ? "clip" : "post";
  return `${n.actor.display_name} commented on your ${what}`;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export async function listNotifications(
  userId: string,
  options: { limit?: number; offset?: number; unreadOnly?: boolean } = {},
): Promise<NotificationListResponse> {
  const params = new URLSearchParams({
    limit: String(options.limit ?? 20),
    offset: String(options.offset ?? 0),
  });
  if (options.unreadOnly) params.set("unread_only", "true");
  const res = await fetch(`${userUrl(userId)}?${params}`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  await check(res, "Failed to load notifications");
  return res.json() as Promise<NotificationListResponse>;
}

export async function getUnreadCount(userId: string): Promise<number> {
  const res = await fetch(userUrl(userId, "/unread-count"), {
    headers: authHeaders(),
    cache: "no-store",
  });
  await check(res, "Failed to load unread count");
  const body = (await res.json()) as { unread_count: number };
  return body.unread_count;
}

export async function markNotificationRead(notificationId: string): Promise<AppNotification> {
  const res = await fetch(
    `${API_BASE}/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: "POST", headers: authHeaders() },
  );
  await check(res, "Failed to mark notification as read");
  return res.json() as Promise<AppNotification>;
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const res = await fetch(userUrl(userId, "/read-all"), {
    method: "POST",
    headers: authHeaders(),
  });
  await check(res, "Failed to mark notifications as read");
}
