// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { saveSession } from "./auth";
import { fetchFollowingFeed, FollowingFeedSignedOutError } from "./followingFeedApi";

const TOKEN = "header.payload.signature";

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

describe("followingFeedApi", () => {
  it("sends the JWT and pagination, and returns the feed", async () => {
    const body = { items: [], total: 0, following_count: 2 };
    const fakeFetch = vi.fn().mockResolvedValue(fakeResponse(200, body));
    vi.stubGlobal("fetch", fakeFetch);

    const result = await fetchFollowingFeed(10, 20);

    expect(result).toEqual(body);
    const [url, init] = fakeFetch.mock.calls[0];
    expect(url).toBe("http://localhost:8000/feed/following?limit=10&offset=20");
    expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
  });

  it("throws FollowingFeedSignedOutError on 401", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(401, { detail: "Not authenticated" })));

    await expect(fetchFollowingFeed()).rejects.toBeInstanceOf(FollowingFeedSignedOutError);
  });

  it("throws a plain error for other failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(500, null)));

    const error = await fetchFollowingFeed().catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(FollowingFeedSignedOutError);
    expect(error.message).toContain("500");
  });
});
