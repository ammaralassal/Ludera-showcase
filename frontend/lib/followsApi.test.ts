import { afterEach, describe, expect, it, vi } from "vitest";

import { followUser, getFollowersCount } from "./followsApi";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("followsApi", () => {
  it("getFollowersCount calls the right URL and returns the counts", async () => {
    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ followers_count: 3, following_count: 5 }),
    });
    vi.stubGlobal("fetch", fakeFetch);

    const result = await getFollowersCount("user-123");

    expect(fakeFetch).toHaveBeenCalledWith(
      "http://localhost:8000/follows/users/user-123/count"
    );
    expect(result).toEqual({ followers_count: 3, following_count: 5 });
  });

  it("followUser throws the backend's error message when the request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ detail: "Cannot follow yourself" }),
      })
    );

    await expect(followUser("user-1", "user-1")).rejects.toThrow(
      "Cannot follow yourself"
    );
  });
});