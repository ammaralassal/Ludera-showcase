"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/toast";
import {
  describeNotification,
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  type AppNotification,
} from "../../lib/notificationsApi";
import {
  announceNotificationsChanged,
  announceNotificationsReceived,
  NotificationItem,
  NOTIFICATIONS_CHANGED_EVENT,
  openNotification,
} from "./notification-list";

/** How often the bell checks for new notifications. */
export const POLL_INTERVAL_MS = 30_000;
const DROPDOWN_LIMIT = 8;
/** More new notifications than this at once become one summary toast. */
const MAX_TOASTS = 3;

function badgeText(count: number): string {
  return count > 99 ? "99+" : String(count);
}

/**
 * Header bell: unread badge, a dropdown with the newest notifications, and a
 * toast when new ones arrive while the app is open.
 */
export default function NotificationBell({ userId }: { userId: string }) {
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null); // null = loading
  const [error, setError] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  // Last count from the server; null until the first check, so notifications
  // that were already waiting don't pop up as toasts on page load.
  const lastCount = useRef<number | null>(null);
  const toasted = useRef(new Set<string>());
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });

  const handleOpen = useCallback(
    (n: AppNotification) => {
      setOpen(false);
      void openNotification(userId, n, (href) => router.push(href));
    },
    [userId, router],
  );

  const toastNew = useCallback(
    async (newCount: number) => {
      try {
        const { items: fresh } = await listNotifications(userId, {
          unreadOnly: true,
          limit: Math.min(newCount, MAX_TOASTS + 1),
        });
        const unseen = fresh.filter((n) => !toasted.current.has(n.notification_id));
        unseen.forEach((n) => toasted.current.add(n.notification_id));
        if (unseen.length === 0) return;

        if (newCount > MAX_TOASTS) {
          toast.add({
            type: "info",
            title: `${newCount} new notifications`,
            description: "New followers and comments are waiting for you.",
            actionProps: { children: "View all", onClick: () => router.push("/notifications") },
          });
          return;
        }
        for (const n of unseen) {
          toast.add({
            title: describeNotification(n),
            description: n.comment_preview ? `“${n.comment_preview}”` : undefined,
            actionProps: { children: "View", onClick: () => handleOpen(n) },
          });
        }
      } catch {
        // Non-fatal: the badge already shows the new count.
      }
    },
    [userId, router, handleOpen],
  );

  const loadList = useCallback(async () => {
    setError(false);
    try {
      const res = await listNotifications(userId, { limit: DROPDOWN_LIMIT });
      setItems(res.items);
      setUnread(res.unread_count);
      lastCount.current = res.unread_count;
    } catch {
      setError(true);
      setItems((prev) => prev ?? []);
    }
  }, [userId]);

  const refreshCount = useCallback(async () => {
    try {
      const count = await getUnreadCount(userId);
      const previous = lastCount.current;
      lastCount.current = count;
      setUnread(count);
      if (previous === null || count === previous) return;
      // The count moved: keep an open dropdown in step with the badge.
      if (openRef.current) void loadList();
      if (count > previous) {
        announceNotificationsReceived();
        void toastNew(count - previous);
      }
    } catch {
      // Offline or signed out; try again on the next tick.
    }
  }, [userId, toastNew, loadList]);

  // Poll, and check right away when the tab regains focus.
  useEffect(() => {
    void refreshCount();
    const timer = window.setInterval(() => void refreshCount(), POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshCount();
    };
    const onChanged = () => {
      void refreshCount();
      if (openRef.current) void loadList();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    };
  }, [refreshCount, loadList]);

  // Fresh list every time the dropdown opens.
  useEffect(() => {
    if (open) void loadList();
  }, [open, loadList]);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function handleMarkAll() {
    if (markingAll || unread === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(userId);
      setUnread(0);
      lastCount.current = 0;
      setItems((prev) => prev?.map((n) => ({ ...n, is_read: true })) ?? prev);
      announceNotificationsChanged();
      toast.add({ type: "success", description: "All notifications marked as read." });
    } catch (err) {
      toast.add({
        type: "error",
        priority: "high",
        description: err instanceof Error ? err.message : "Couldn't mark notifications as read.",
      });
    } finally {
      setMarkingAll(false);
    }
  }

  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="true"
        className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        style={{ transition: "background-color 150ms ease, color 150ms ease" }}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span
            data-testid="unread-badge"
            aria-hidden="true"
            className="absolute flex items-center justify-center rounded-full font-semibold"
            style={{
              top: "2px",
              right: "1px",
              minWidth: "17px",
              height: "17px",
              padding: "0 4px",
              fontSize: "0.65rem",
              fontVariantNumeric: "tabular-nums",
              background: "var(--accent-primary)",
              color: "var(--accent-on)",
              border: "2px solid var(--bg-secondary)",
              boxSizing: "content-box",
            }}
          >
            {badgeText(unread)}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label="Notifications"
          style={{
            position: "absolute",
            top: "calc(100% + 10px)",
            right: 0,
            width: "min(380px, calc(100vw - 32px))",
            backgroundColor: "var(--bg-secondary)",
            border: "1px solid var(--bg-elevated)",
            borderRadius: "10px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
            overflow: "hidden",
          }}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--bg-elevated)] px-4 py-3">
            <span className="text-sm font-semibold text-[var(--text-primary)]">Notifications</span>
            <button
              type="button"
              onClick={() => void handleMarkAll()}
              disabled={markingAll || unread === 0}
              className="cursor-pointer border-none bg-transparent p-0 text-xs text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] disabled:cursor-default disabled:text-[var(--text-muted)]"
            >
              {markingAll ? "Marking…" : "Mark all as read"}
            </button>
          </div>

          <div style={{ maxHeight: "min(440px, 70vh)", overflowY: "auto" }} className="p-1.5">
            {items === null && (
              <p role="status" className="m-0 py-6 text-center text-xs text-[var(--text-muted)]">
                Loading…
              </p>
            )}
            {items !== null && error && items.length === 0 && (
              <p role="alert" className="m-0 py-6 text-center text-xs text-[var(--text-muted)]">
                Couldn&apos;t load notifications.{" "}
                <button type="button" onClick={() => void loadList()} className="cursor-pointer border-none bg-transparent p-0 text-xs text-[var(--accent-primary)] underline">
                  Retry
                </button>
              </p>
            )}
            {items !== null && !error && items.length === 0 && (
              <p className="m-0 py-8 text-center text-xs text-[var(--text-muted)]">
                No notifications yet. New followers and comments show up here.
              </p>
            )}
            {items !== null && items.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {items.map((n) => (
                  <li key={n.notification_id}>
                    <NotificationItem notification={n} onOpen={handleOpen} compact />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-[var(--bg-elevated)] px-4 py-2.5 text-center text-xs"
          >
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
