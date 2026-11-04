import { afterEach, describe, expect, it, vi } from "vitest";

import { searchGames } from "./gamesApi";
import { parseGenre } from "./genres";
import { fetchFeedForViewer } from "./videosApi";

const emptyFeed = { items: [], total: 0, personalized: false, ranker: "recency", trace: null };

function okFetch(body: unknown) {
  return vi.fn().mockResolvedValue({ ok: true, json: async () => body });
}

function calledUrl(fakeFetch: ReturnType<typeof vi.fn>, call = 0): URL {
  return new URL(fakeFetch.mock.calls[call][0] as string);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseGenre", () => {
  it("accepts known genres and rejects anything else", () => {
    expect(parseGenre("Horror")).toBe("Horror");
    expect(parseGenre("horror")).toBeNull();
    expect(parseGenre("Sports")).toBeNull();
    expect(parseGenre(null)).toBeNull();
  });
});

describe("searchGames", () => {
  it("sends the genre alongside title and platform", async () => {
    const fakeFetch = okFetch([]);
    vi.stubGlobal("fetch", fakeFetch);

    await searchGames("space", "PC", "Cozy");

    const url = calledUrl(fakeFetch);
    expect(url.pathname).toBe("/games/search");
    expect(url.searchParams.get("q")).toBe("space");
    expect(url.searchParams.get("platform")).toBe("PC");
    expect(url.searchParams.get("genre")).toBe("Cozy");
  });
});

describe("fetchFeedForViewer", () => {
  it("filters the anonymous feed by genre", async () => {
    const fakeFetch = okFetch(emptyFeed);
    vi.stubGlobal("fetch", fakeFetch);

    await fetchFeedForViewer(null, 20, 0, { genre: "Horror" });

    expect(calledUrl(fakeFetch).searchParams.get("genre")).toBe("Horror");
  });

  it("keeps the genre when the ranked feed falls back to newest-first", async () => {
    const fakeFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, json: async () => emptyFeed });
    vi.stubGlobal("fetch", fakeFetch);

    await fetchFeedForViewer("viewer-1", 20, 0, { genre: "RPG", explain: true });

    const fallback = calledUrl(fakeFetch, 1);
    expect(fallback.searchParams.get("genre")).toBe("RPG");
    expect(fallback.searchParams.has("viewer_id")).toBe(false);
    expect(fallback.searchParams.has("explain")).toBe(false);
  });
});
