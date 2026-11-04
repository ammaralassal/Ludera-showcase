// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { saveSession } from "./auth";
import {
  fetchStudioAnalytics,
  formatCount,
  formatRate,
  formatWatchTime,
  NotDeveloperError,
  NotSignedInError,
  reportClipClickThrough,
  reportClipView,
  resetClipAnalyticsMemory,
  viewSessionId,
} from "./clipAnalytics";

function signIn() {
  saveSession({
    access_token: "tok",
    token_type: "bearer",
    expires_in: 3600,
    user: { user_id: "u", username: "aurora", email: "a@x", role: "developer", roles: ["player", "developer"] },
  });
}

function stubFetch(response: Response | (() => Response) = new Response(null, { status: 201 })) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(typeof response === "function" ? response() : response)
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  resetClipAnalyticsMemory();
});

describe("reportClipView", () => {
  it("posts one view per clip per session with keepalive", () => {
    const fetchMock = stubFetch();

    reportClipView("clip-1");
    reportClipView("clip-1");
    reportClipView("clip-2");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/videos\/clip-1\/view$/);
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(String(init.body))).toEqual({ session_id: viewSessionId() });
  });

  it("keeps the same session id for the whole tab", () => {
    const first = viewSessionId();
    expect(first).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(viewSessionId()).toBe(first);
  });

  it("sends the token when signed in", () => {
    signIn();
    const fetchMock = stubFetch();

    reportClipView("clip-1");

    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("swallows a fetch that throws", () => {
    vi.stubGlobal("fetch", () => {
      throw new Error("offline");
    });
    expect(() => reportClipView("clip-1")).not.toThrow();
  });
});

describe("reportClipClickThrough", () => {
  it("posts the source without waiting", () => {
    const fetchMock = stubFetch(new Response(null, { status: 500 }));

    reportClipClickThrough("clip-7", "homepage");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/videos\/clip-7\/click-through$/);
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(String(init.body))).toEqual({ source: "homepage" });
  });

  it("ignores a rejected request", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("blocked"))));
    expect(() => reportClipClickThrough("clip-7", "feed")).not.toThrow();
    await Promise.resolve();
  });
});

describe("fetchStudioAnalytics", () => {
  const report = {
    totals: { games: 0, clips: 0, views: 0, likes: 0, watch_seconds: 0, click_throughs: 0, click_through_rate: null },
    games: [],
    clips: [],
  };

  it("loads the signed-in studio's report with the auth header", async () => {
    signIn();
    const fetchMock = stubFetch(new Response(JSON.stringify(report), { status: 200 }));

    await expect(fetchStudioAnalytics()).resolves.toEqual(report);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/developer\/analytics$/);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("maps 401 and 403 to typed errors", async () => {
    stubFetch(new Response(null, { status: 401 }));
    await expect(fetchStudioAnalytics()).rejects.toBeInstanceOf(NotSignedInError);

    stubFetch(new Response(JSON.stringify({ detail: "Developer role required." }), { status: 403 }));
    await expect(fetchStudioAnalytics()).rejects.toBeInstanceOf(NotDeveloperError);
  });

  it("explains a network failure in plain words", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(fetchStudioAnalytics()).rejects.toThrow(/Can't reach the Ludera server/);
  });

  it("surfaces the server message for other failures", async () => {
    stubFetch(new Response(JSON.stringify({ detail: "Database is down" }), { status: 500 }));
    await expect(fetchStudioAnalytics()).rejects.toThrow("Database is down");
  });
});

describe("formatting", () => {
  it("formats counts", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(1234)).toBe("1,234");
    expect(formatCount(18_400)).toBe("18.4K");
  });

  it("formats watch time", () => {
    expect(formatWatchTime(0)).toBe("0s");
    expect(formatWatchTime(44.6)).toBe("45s");
    expect(formatWatchTime(200)).toBe("3m 20s");
    expect(formatWatchTime(3840)).toBe("1h 4m");
    expect(formatWatchTime(7200)).toBe("2h");
  });

  it("formats rates", () => {
    expect(formatRate(null)).toBe("—");
    expect(formatRate(0)).toBe("0%");
    expect(formatRate(0.0456)).toBe("4.6%");
    expect(formatRate(0.5)).toBe("50%");
  });
});
