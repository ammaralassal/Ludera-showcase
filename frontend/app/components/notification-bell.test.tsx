// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import NotificationBell, { POLL_INTERVAL_MS } from "./notification-bell";
import { NOTIFICATIONS_RECEIVED_EVENT } from "./notification-list";
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
} from "../../lib/notificationsApi";
import { toast } from "@/components/ui/toast";
import { saveSession } from "@/lib/auth";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

// Fake API and toasts, so no backend or toast viewport is needed.
vi.mock("../../lib/notificationsApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/notificationsApi")>()),
  getUnreadCount: vi.fn(),
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

function makeNotification(overrides: Partial<AppNotification>): AppNotification {
  return {
    notification_id: "n-1",
    type: "follow",
    target_kind: "profile",
    link: "/user/alice",
    is_read: false,
    created_at: new Date().toISOString(),
    actor: { user_id: "u-alice", username: "alice", display_name: "Alice", avatar_url: null },
    comment_preview: null,
    ...overrides,
  };
}

const newest = makeNotification({
  notification_id: "n-2",
  type: "comment",
  target_kind: "post",
  link: "/post/p-1",
  actor: { user_id: "u-carol", username: "carol", display_name: "Carol", avatar_url: null },
  comment_preview: "Great update!",
});
const older = makeNotification({ notification_id: "n-1", is_read: true });

beforeEach(() => {
  vi.mocked(getUnreadCount).mockResolvedValue(1);
  vi.mocked(listNotifications).mockResolvedValue({
    items: [newest, older],
    total: 2,
    unread_count: 1,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("NotificationBell", () => {
  it("shows the unread count on the bell", async () => {
    render(<NotificationBell userId="u-bob" />);

    expect(await screen.findByRole("button", { name: "Notifications, 1 unread" })).toBeTruthy();
    expect(screen.getByTestId("unread-badge").textContent).toBe("1");
    expect(getUnreadCount).toHaveBeenCalledWith("u-bob");
  });

  it("lists notifications newest first", async () => {
    render(<NotificationBell userId="u-bob" />);
    fireEvent.click(await screen.findByRole("button", { name: /Notifications/ }));

    const rows = await screen.findAllByRole("button", { name: /following you|commented on/ });
    expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual([
      "Carol commented on your post (unread)",
      "Alice started following you",
    ]);
    expect(screen.getByText("“Great update!”")).toBeTruthy();
  });

  it("clicking a notification marks it as read and opens its target", async () => {
    vi.mocked(markNotificationRead).mockResolvedValue({ ...newest, is_read: true });
    render(<NotificationBell userId="u-bob" />);
    fireEvent.click(await screen.findByRole("button", { name: /Notifications/ }));

    fireEvent.click(await screen.findByRole("button", { name: /Carol commented/ }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/post/p-1"));
    expect(markNotificationRead).toHaveBeenCalledWith("n-2");
  });

  it("'Mark all as read' sets the unread count to 0", async () => {
    vi.mocked(markAllNotificationsRead).mockResolvedValue(undefined);
    render(<NotificationBell userId="u-bob" />);
    fireEvent.click(await screen.findByRole("button", { name: "Notifications, 1 unread" }));

    // Later requests see the new state too.
    vi.mocked(getUnreadCount).mockResolvedValue(0);
    vi.mocked(listNotifications).mockResolvedValue({
      items: [{ ...newest, is_read: true }, older],
      total: 2,
      unread_count: 0,
    });
    fireEvent.click(await screen.findByRole("button", { name: "Mark all as read" }));

    expect(await screen.findByRole("button", { name: "Notifications" })).toBeTruthy();
    expect(screen.queryByTestId("unread-badge")).toBeNull();
    expect(markAllNotificationsRead).toHaveBeenCalledWith("u-bob");
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ type: "success" }));
  });

  it("raises a toast when a new notification arrives", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(getUnreadCount).mockResolvedValue(0);
    render(<NotificationBell userId="u-bob" />);
    await waitFor(() => expect(getUnreadCount).toHaveBeenCalledTimes(1));

    vi.mocked(getUnreadCount).mockResolvedValue(1);
    vi.mocked(listNotifications).mockResolvedValue({ items: [newest], total: 1, unread_count: 1 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    });

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Carol commented on your post" }),
      ),
    );
    expect(screen.getByTestId("unread-badge").textContent).toBe("1");
  });

  it("refreshes the open list when a new notification arrives", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(listNotifications).mockResolvedValue({ items: [older], total: 1, unread_count: 0 });
    vi.mocked(getUnreadCount).mockResolvedValue(0);
    render(<NotificationBell userId="u-bob" />);
    fireEvent.click(await screen.findByRole("button", { name: "Notifications" }));
    expect(await screen.findByRole("button", { name: /Alice started/ })).toBeTruthy();

    vi.mocked(getUnreadCount).mockResolvedValue(1);
    vi.mocked(listNotifications).mockResolvedValue({
      items: [newest, older],
      total: 2,
      unread_count: 1,
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    });

    expect(await screen.findByRole("button", { name: /Carol commented/ })).toBeTruthy();
    expect(screen.getByTestId("unread-badge").textContent).toBe("1");
  });

  it("tells the notifications page when new notifications arrive", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(getUnreadCount).mockResolvedValue(0);
    const onReceived = vi.fn();
    window.addEventListener(NOTIFICATIONS_RECEIVED_EVENT, onReceived);
    render(<NotificationBell userId="u-bob" />);
    await waitFor(() => expect(getUnreadCount).toHaveBeenCalledTimes(1));

    vi.mocked(getUnreadCount).mockResolvedValue(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    });

    await waitFor(() => expect(onReceived).toHaveBeenCalledTimes(1));
    window.removeEventListener(NOTIFICATIONS_RECEIVED_EVENT, onReceived);
  });

  it("does not toast notifications that were already waiting on page load", async () => {
    vi.mocked(getUnreadCount).mockResolvedValue(5);
    render(<NotificationBell userId="u-bob" />);

    expect(await screen.findByRole("button", { name: "Notifications, 5 unread" })).toBeTruthy();
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("asks the API with the signed-in user's Bearer token", async () => {
    // Use the real API client for the count, with a fake fetch underneath.
    const actual = await vi.importActual<typeof import("../../lib/notificationsApi")>(
      "../../lib/notificationsApi",
    );
    vi.mocked(getUnreadCount).mockImplementation(actual.getUnreadCount);
    const fakeFetch = vi
      .fn()
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ unread_count: 2 }) });
    vi.stubGlobal("fetch", fakeFetch);
    saveSession({
      access_token: "header.payload.signature",
      token_type: "bearer",
      expires_in: 3600,
      user: { user_id: "u-bob", username: "bob", email: "b@test.dev", role: "player", roles: ["player"] },
    });

    render(<NotificationBell userId="u-bob" />);

    expect(await screen.findByRole("button", { name: "Notifications, 2 unread" })).toBeTruthy();
    const [url, init] = fakeFetch.mock.calls[0];
    expect(url).toBe("http://localhost:8000/users/u-bob/notifications/unread-count");
    expect(init.headers).toEqual({ Authorization: "Bearer header.payload.signature" });
  });
});
