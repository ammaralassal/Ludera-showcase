"use client";

import {
  describeNotification,
  markNotificationRead,
  type AppNotification,
} from "../../lib/notificationsApi";
import { formatRelativeTime } from "../../lib/postsApi";
import ProfileAvatar from "./profile-avatar";

/**
 * Fired on window whenever notifications change read state, so the header
 * bell and the /notifications page stay in sync.
 */
export const NOTIFICATIONS_CHANGED_EVENT = "ludera:notifications-changed";

export function announceNotificationsChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}

/**
 * Fired by the header bell when its poll finds new notifications, so an open
 * /notifications page shows them without a reload.
 */
export const NOTIFICATIONS_RECEIVED_EVENT = "ludera:notifications-received";

export function announceNotificationsReceived() {
  window.dispatchEvent(new Event(NOTIFICATIONS_RECEIVED_EVENT));
}

/**
 * Mark a notification as read (if it isn't yet), then go to its target.
 * Navigation still happens if marking fails, so the click is never lost.
 */
export async function openNotification(
  notification: AppNotification,
  navigate: (href: string) => void,
): Promise<void> {
  if (!notification.is_read) {
    try {
      await markNotificationRead(notification.notification_id);
      announceNotificationsChanged();
    } catch {
      // Non-fatal: the badge catches up on the next poll.
    }
  }
  navigate(notification.link);
}

function TypeIcon({ type }: { type: AppNotification["type"] }) {
  return (
    <span
      aria-hidden="true"
      className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full"
      style={{
        background: type === "comment" ? "var(--accent-secondary)" : "var(--accent-primary)",
        color: "#111",
        border: "2px solid var(--bg-secondary)",
      }}
    >
      <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        {type === "follow" ? (
          <path d="M12 5v14M5 12h14" />
        ) : type === "post" ? (
          <path d="M4 4h16v16H4zM8 9h8M8 13h8M8 17h5" />
        ) : (
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        )}
      </svg>
    </span>
  );
}

interface NotificationItemProps {
  notification: AppNotification;
  onOpen: (notification: AppNotification) => void;
  compact?: boolean;
}

/** One row: avatar, "who did what", comment preview, time, unread dot. */
export function NotificationItem({ notification: n, onOpen, compact = false }: NotificationItemProps) {
  const text = describeNotification(n);
  return (
    <button
      type="button"
      onClick={() => onOpen(n)}
      className={`flex w-full items-start gap-3 rounded-lg border-none text-left cursor-pointer hover:bg-[var(--bg-elevated)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${
        compact ? "px-3 py-2.5" : "px-4 py-3"
      }`}
      style={{
        background: n.is_read ? "transparent" : "rgba(0, 138, 255, 0.07)",
        transition: "background-color 150ms ease",
      }}
      aria-label={`${text}${n.is_read ? "" : " (unread)"}`}
    >
      <span className="relative flex-shrink-0">
        <ProfileAvatar src={n.actor.avatar_url} name={n.actor.display_name} size={compact ? 34 : 40} ring="transparent" />
        <TypeIcon type={n.type} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`text-[var(--text-primary)] ${compact ? "text-xs" : "text-sm"} ${n.is_read ? "" : "font-medium"}`}>
          {text}
        </span>
        {n.comment_preview && (
          <span className="truncate text-xs text-[var(--text-muted)]">&ldquo;{n.comment_preview}&rdquo;</span>
        )}
        <time dateTime={n.created_at} className="text-[var(--text-muted)]" style={{ fontSize: "0.7rem" }}>
          {formatRelativeTime(n.created_at)}
        </time>
      </span>
      {!n.is_read && (
        <span
          aria-hidden="true"
          className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-[var(--accent-primary)]"
        />
      )}
    </button>
  );
}
