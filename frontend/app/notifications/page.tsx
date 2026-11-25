"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/toast";
import {
  listNotifications,
  markAllNotificationsRead,
  type AppNotification,
} from "../../lib/notificationsApi";
import {
  announceNotificationsChanged,
  NotificationItem,
  NOTIFICATIONS_CHANGED_EVENT,
  NOTIFICATIONS_RECEIVED_EVENT,
  openNotification,
} from "../components/notification-list";
import { useSession } from "@/lib/useSession";

const PAGE_SIZE = 20;

/** Every notification for the signed-in user, newest first. */
export default function NotificationsPage() {
  const router = useRouter();
  const { user, ready } = useSession();
  // undefined until the session has been read (avoids a signed-out flash).
  const userId = ready ? (user?.user_id ?? null) : undefined;
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<AppNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const requestSeq = useRef(0);

  const shownCount = useRef(0);
  useEffect(() => {
    shownCount.current = items.length;
  });

  // Only the latest request wins, so flipping the filter quickly never shows
  // a stale list. A quiet refresh (new or re-read notifications) keeps the
  // current list on screen and keeps every page already loaded.
  const load = useCallback(async (quiet = false) => {
    if (!userId) return;
    const seq = ++requestSeq.current;
    if (!quiet) setStatus("loading");
    try {
      const res = await listNotifications(userId, {
        limit: quiet ? Math.min(Math.max(PAGE_SIZE, shownCount.current), 100) : PAGE_SIZE,
        unreadOnly: filter === "unread",
      });
      if (seq !== requestSeq.current) return;
      setItems(res.items);
      setTotal(res.total);
      setUnread(res.unread_count);
      setStatus("ready");
    } catch {
      // A failed background refresh leaves the current list alone.
      if (seq === requestSeq.current && !quiet) setStatus("error");
    }
  }, [userId, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  // Stay in sync with the header bell: it marks things read, and its poll
  // announces new notifications.
  useEffect(() => {
    const refresh = () => void load(true);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    window.addEventListener(NOTIFICATIONS_RECEIVED_EVENT, refresh);
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
      window.removeEventListener(NOTIFICATIONS_RECEIVED_EVENT, refresh);
    };
  }, [load]);

  async function loadMore() {
    if (!userId) return;
    const seq = requestSeq.current;
    setLoadingMore(true);
    try {
      const res = await listNotifications(userId, {
        limit: PAGE_SIZE,
        offset: items.length,
        unreadOnly: filter === "unread",
      });
      if (seq !== requestSeq.current) return;
      // New notifications shift offsets; skip anything already shown.
      setItems((prev) => {
        const seen = new Set(prev.map((n) => n.notification_id));
        return [...prev, ...res.items.filter((n) => !seen.has(n.notification_id))];
      });
      setTotal(res.total);
      setUnread(res.unread_count);
    } catch {
      toast.add({ type: "error", description: "Couldn't load more notifications." });
    } finally {
      setLoadingMore(false);
    }
  }

  function handleOpen(n: AppNotification) {
    if (!userId) return;
    void openNotification(n, (href) => router.push(href));
  }

  async function handleMarkAll() {
    if (!userId || markingAll || unread === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(userId);
      setUnread(0);
      if (filter === "unread") {
        setItems([]);
        setTotal(0);
      } else {
        setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      }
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

  return (
    <main className="mx-auto w-full max-w-[640px] px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0">Notifications</h1>
          {userId && status === "ready" && (
            <p className="m-0 mt-1 text-sm text-[var(--text-muted)]" style={{ fontVariantNumeric: "tabular-nums" }}>
              {unread === 0 ? "You're all caught up." : `${unread} unread`}
            </p>
          )}
        </div>
        {userId && (
          <button
            type="button"
            onClick={() => void handleMarkAll()}
            disabled={markingAll || unread === 0}
            className="btn btn-secondary btn-sm disabled:cursor-default disabled:opacity-50"
          >
            {markingAll ? "Marking…" : "Mark all as read"}
          </button>
        )}
      </div>

      {userId === null && (
        <div className="card flex flex-col items-center gap-3 text-center text-sm text-[var(--text-muted)]">
          <p className="m-0">Log in to see your notifications.</p>
          <Link href="/login?next=/notifications" className="btn btn-primary btn-sm">
            Log in
          </Link>
        </div>
      )}

      {userId && (
        <div className="card !p-2">
          <div role="tablist" aria-label="Filter notifications" className="flex gap-1 border-b border-[var(--bg-elevated)] px-2 pb-2">
            {(["all", "unread"] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className="cursor-pointer rounded-md border-none px-3 py-1.5 text-xs font-medium capitalize"
                style={{
                  background: filter === f ? "var(--bg-elevated)" : "transparent",
                  color: filter === f ? "var(--text-primary)" : "var(--text-muted)",
                  transition: "background-color 150ms ease, color 150ms ease",
                }}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="pt-1.5">
            {status === "loading" && (
              <p role="status" className="m-0 py-10 text-center text-sm text-[var(--text-muted)]">
                Loading notifications…
              </p>
            )}
            {status === "error" && (
              <p role="alert" className="m-0 py-10 text-center text-sm text-[var(--text-muted)]">
                Couldn&apos;t load notifications.{" "}
                <button type="button" onClick={() => void load()} className="cursor-pointer border-none bg-transparent p-0 text-sm text-[var(--accent-primary)] underline">
                  Retry
                </button>
              </p>
            )}
            {status === "ready" && items.length === 0 && (
              <p className="m-0 py-10 text-center text-sm text-[var(--text-muted)]">
                {filter === "unread"
                  ? "No unread notifications."
                  : "No notifications yet. New followers and comments show up here."}
              </p>
            )}
            {status === "ready" && items.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {items.map((n) => (
                  <li key={n.notification_id}>
                    <NotificationItem notification={n} onOpen={handleOpen} />
                  </li>
                ))}
              </ul>
            )}
            {status === "ready" && items.length < total && (
              <div className="flex justify-center py-3">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="cursor-pointer border-none bg-transparent text-sm text-[var(--accent-primary)] disabled:opacity-50"
                >
                  {loadingMore ? "Loading…" : `Show more (${total - items.length})`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
