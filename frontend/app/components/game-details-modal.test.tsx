// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import GameDetailsModal from "./game-details-modal";
import { getSaveStatus, saveGame, unsaveGame } from "../../lib/libraryApi";

vi.mock("../../lib/libraryApi", () => ({
  getSaveStatus: vi.fn(),
  saveGame: vi.fn(),
  unsaveGame: vi.fn(),
  NotSignedInError: class NotSignedInError extends Error {},
}));

const game = {
  id: "clip-1",
  gameId: "game-1",
  gameTitle: "Glyph Quest",
  developerName: "aurora",
  developerUsername: "aurora",
  description: "Ancient glyphs.",
  genre: "Puzzle",
  platform: "PC",
  releaseStatus: "In development",
  tags: ["puzzle"],
};

beforeEach(() => {
  vi.mocked(getSaveStatus).mockResolvedValue(false);
  vi.mocked(saveGame).mockResolvedValue(undefined);
  vi.mocked(unsaveGame).mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Game details modal", () => {
  it("saves the game from the feed details", async () => {
    render(
      <GameDetailsModal game={game} isOpen onClose={() => {}} currentUserId="user-1" />
    );

    fireEvent.click(await screen.findByRole("button", { name: "Save" }));

    expect(await screen.findByRole("button", { name: "Saved" })).toBeTruthy();
    expect(saveGame).toHaveBeenCalledWith("game-1", "user-1");
  });
});
