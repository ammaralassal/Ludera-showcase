// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { saveSession } from "./auth";
import {
  describeNotification,
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NotSignedInError,
  type AppNotification,
} from "./notificationsApi";

const TOKEN = "header.payload.signature";
const BEARER = { Authorization: `Bearer ${TOKEN}` };

beforeEach(() => {
  saveSession({
    access_token: TOKEN,
    token_type: "bearer",
    expires_in: 3600,
    user: { user_id: "u-bob", username: "bob", email: "b@test.dev", role: "player", roles: ["player"] },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function fakeResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

const notification: AppNotification = {
  notification_id: "n-1",
  type: "comment",
  target_kind: "clip",
  link: "/game/g-1?clip=c-1",
  is_read: false,
  created_at: "2026-11-01T12:00:00+00:00",
  actor: { user_id: "u-alice", username: "alice", display_name: "Alice", avatar_url: null },
  comment_preview: "Love it",
};

describe("notificationsApi", () => {
  it("listNotifications asks for the signed-in user's notifications", async () => {
    const fakeFetch = vi.fn().mockResolvedValue(
      fakeResponse(200, { items: [notification], total: 1, unread_count: 1 }),
    );
    vi.stubGlobal("fetch", fakeFetch);

    const result = await listNotifications("u-bob", { limit: 5, unreadOnly: true });

    const [url, init] = fakeFetch.mock.calls[0];
    expect(url).toBe(
      "http://localhost:8000/users/u-bob/notifications?limit=5&offset=0&unread_only=true",
    );
    // The user comes from the token; no X-User-Id header.
    expect(init.headers).toEqual(BEARER);
    expect(result.items).toEqual([notification]);
  });

  it("getUnreadCount returns the number for the bell", async () => {
    const fakeFetch = vi.fn().mockResolvedValue(fakeResponse(200, { unread_count: 4 }));
    vi.stubGlobal("fetch", fakeFetch);

    expect(await getUnreadCount("u-bob")).toBe(4);
    expect(fakeFetch.mock.calls[0][1].headers).toEqual(BEARER);
  });

  it("markNotificationRead and markAllNotificationsRead POST with the Bearer token", async () => {
    const fakeFetch = vi
      .fn()
      .mockResolvedValueOnce(fakeResponse(200, { ...notification, is_read: true }))
      .mockResolvedValueOnce(fakeResponse(200, { unread_count: 0 }));
    vi.stubGlobal("fetch", fakeFetch);

    await markNotificationRead("n-1");
    await markAllNotificationsRead("u-bob");

    expect(fakeFetch).toHaveBeenNthCalledWith(1, "http://localhost:8000/notifications/n-1/read", {
      method: "POST",
      headers: BEARER,
    });
    expect(fakeFetch).toHaveBeenNthCalledWith(
      2,
      "http://localhost:8000/users/u-bob/notifications/read-all",
      { method: "POST", headers: BEARER },
    );
  });

  it("sends no Authorization header when signed out", async () => {
    localStorage.clear();
    const fakeFetch = vi.fn().mockResolvedValue(fakeResponse(401, { detail: "Not authenticated." }));
    vi.stubGlobal("fetch", fakeFetch);

    await expect(getUnreadCount("u-bob")).rejects.toBeInstanceOf(NotSignedInError);
    expect(fakeFetch.mock.calls[0][1].headers).toEqual({});
  });

  it("throws the backend's message on 403 and NotSignedInError on 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(fakeResponse(403, { detail: "You can only see your own notifications." }))
        .mockResolvedValueOnce(fakeResponse(401, { detail: "Sign in to continue." })),
    );

    await expect(listNotifications("u-someone-else")).rejects.toThrow(
      "You can only see your own notifications.",
    );
    await expect(getUnreadCount("u-bob")).rejects.toBeInstanceOf(NotSignedInError);
  });

  it("describeNotification says who did what", () => {
    expect(describeNotification(notification)).toBe("Alice commented on your clip");
    expect(describeNotification({ ...notification, target_kind: "post" })).toBe(
      "Alice commented on your post",
    );
    expect(
      describeNotification({ ...notification, type: "follow", target_kind: "profile" }),
    ).toBe("Alice started following you");
    expect(
      describeNotification({ ...notification, type: "post", target_kind: "post" }),
    ).toBe("Alice published a new post");
  });
});
