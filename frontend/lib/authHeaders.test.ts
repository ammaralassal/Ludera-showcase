// @vitest-environment jsdom
// CAP-57: API calls send the signed-in user's token and never a user id.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { saveSession } from "./auth";
import { followGame, followUser, getFollowing } from "./followsApi";
import { createGame, getMyGames } from "./gamesApi";
import { getPendingGames } from "./adminApi";
import { fetchFeed, listClips } from "./videosApi";
import { saveGame } from "./libraryApi";
import { likeClip } from "./clipLikesApi";
import { createComment } from "./commentsApi";
import { getMyProfile } from "./userProfilesApi";
import { deletePost } from "./postsApi";

const fakeFetch = vi.fn();

function lastRequest(): { url: string; headers: Record<string, string> } {
  const [url, init] = fakeFetch.mock.calls.at(-1)!;
  return { url: String(url), headers: (init?.headers ?? {}) as Record<string, string> };
}

beforeEach(() => {
  fakeFetch.mockReset().mockResolvedValue({ ok: true, json: async () => [] });
  vi.stubGlobal("fetch", fakeFetch);
  saveSession({
    access_token: "header.payload.signature",
    token_type: "bearer",
    expires_in: 3600,
    user: { user_id: "u-1", username: "alice", email: "a@test.dev", role: "developer", roles: ["player", "developer"] },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("API clients use the Bearer token", () => {
  it.each([
    ["followUser", () => followUser("bob")],
    ["getFollowing", () => getFollowing()],
    ["createGame", () => createGame({ title: "G", platform: "PC", genre: "RPG" })],
    ["getMyGames", () => getMyGames()],
    ["getPendingGames", () => getPendingGames()],
    ["listClips", () => listClips("game-1")],
    ["followGame", () => followGame("game-1")],
    ["fetchFeed", () => fetchFeed()],
    ["saveGame", () => saveGame("game-1")],
    ["likeClip", () => likeClip("clip-1")],
    ["createComment", () => createComment({ kind: "clip", id: "clip-1" }, "hi")],
    ["getMyProfile", () => getMyProfile()],
    ["deletePost", () => deletePost("post-1")],
  ])("%s sends Authorization: Bearer and no user id", async (_name, call) => {
    await call().catch(() => {});

    const { url, headers } = lastRequest();
    expect(headers.Authorization).toBe("Bearer header.payload.signature");
    expect(headers["X-Developer-Id"]).toBeUndefined();
    expect(headers["X-Admin-Id"]).toBeUndefined();
    expect(url).not.toContain("current_user_id");
  });

  it("sends no Authorization header when signed out", async () => {
    localStorage.clear();

    await getFollowing().catch(() => {});

    expect(lastRequest().headers.Authorization).toBeUndefined();
  });
});
