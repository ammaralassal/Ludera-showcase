import { afterEach, describe, expect, it, vi } from "vitest";

import { listLibrary, NotSignedInError, saveGame } from "./libraryApi";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("libraryApi", () => {
  it("saveGame sends the signed-in player", async () => {
    const fakeFetch = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal("fetch", fakeFetch);

    await saveGame("game-1", "user-1");

    expect(fakeFetch).toHaveBeenCalledWith("http://localhost:8000/library/games/game-1", {
      method: "PUT",
      headers: { "X-User-Id": "user-1" },
    });
  });

  it("a 401 is a sign-in error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: "Sign in to continue." }),
      })
    );

    await expect(saveGame("game-1", "user-1")).rejects.toBeInstanceOf(NotSignedInError);
  });

  it("listLibrary returns the saved games", async () => {
    const games = [
      {
        game_id: "game-1",
        title: "Glyph Quest",
        cover_image_url: "https://example.com/cover.png",
        developer_username: "aurora",
        studio_name: "Aurora Studio",
        saved_at: "2026-02-01T00:00:00",
      },
    ];
    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => games,
    });
    vi.stubGlobal("fetch", fakeFetch);

    await expect(listLibrary("user-1")).resolves.toEqual(games);
    expect(fakeFetch).toHaveBeenCalledWith("http://localhost:8000/library", {
      headers: { "X-User-Id": "user-1" },
    });
  });
});
