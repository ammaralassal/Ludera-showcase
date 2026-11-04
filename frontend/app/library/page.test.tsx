// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import LibraryPage from "./page";
import { saveSession } from "../../lib/auth";
import { listLibrary, type LibraryGame } from "../../lib/libraryApi";

vi.mock("../../lib/libraryApi", () => ({
  listLibrary: vi.fn(),
  NotSignedInError: class NotSignedInError extends Error {},
}));

const glyph: LibraryGame = {
  game_id: "game-1",
  title: "Glyph Quest",
  cover_image_url: "https://example.com/glyph.png",
  developer_username: "aurora",
  studio_name: "Aurora Studio",
  saved_at: "2026-02-01T00:00:00",
};

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Library page", () => {
  it("tells a signed-out player to sign in", async () => {
    render(<LibraryPage />);

    expect(await screen.findByText(/Log in to see games you save/)).toBeTruthy();
    expect(listLibrary).not.toHaveBeenCalled();
  });

  it("explains how to save a game when the library is empty", async () => {
    saveSession({
      access_token: "test-token",
      token_type: "bearer",
      expires_in: 3600,
      user: { user_id: "user-1", username: "user-1", email: "user-1@ludera.dev", role: "player", roles: ["player"] },
    });
    vi.mocked(listLibrary).mockResolvedValue([]);

    render(<LibraryPage />);

    expect(await screen.findByText("Your library is empty.")).toBeTruthy();
    expect(
      screen.getByText(/Open a game and choose Save, or choose View Details on a feed clip/)
    ).toBeTruthy();
  });

  it("lists a saved game with its cover, title, and developer", async () => {
    saveSession({
      access_token: "test-token",
      token_type: "bearer",
      expires_in: 3600,
      user: { user_id: "user-1", username: "user-1", email: "user-1@ludera.dev", role: "player", roles: ["player"] },
    });
    vi.mocked(listLibrary).mockResolvedValue([glyph]);

    render(<LibraryPage />);

    expect(await screen.findByRole("heading", { name: "Glyph Quest" })).toBeTruthy();
    expect(screen.getByText("Aurora Studio")).toBeTruthy();
    const cover = document.querySelector("img");
    expect(cover?.getAttribute("src")).toBe("https://example.com/glyph.png");
    expect(screen.getByRole("link", { name: /Glyph Quest/ }).getAttribute("href")).toBe(
      "/game/game-1"
    );
  });

  it("offers a retry when the library fails to load", async () => {
    saveSession({
      access_token: "test-token",
      token_type: "bearer",
      expires_in: 3600,
      user: { user_id: "user-1", username: "user-1", email: "user-1@ludera.dev", role: "player", roles: ["player"] },
    });
    vi.mocked(listLibrary).mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce([glyph]);

    render(<LibraryPage />);

    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load your library.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Glyph Quest" })).toBeTruthy();
    expect(listLibrary).toHaveBeenCalledTimes(2);
  });
});
