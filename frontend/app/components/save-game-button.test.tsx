// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SaveGameButton from "./save-game-button";
import { getSaveStatus, saveGame, unsaveGame } from "../../lib/libraryApi";

vi.mock("../../lib/libraryApi", () => ({
  getSaveStatus: vi.fn(),
  saveGame: vi.fn(),
  unsaveGame: vi.fn(),
  NotSignedInError: class NotSignedInError extends Error {},
}));

beforeEach(() => {
  vi.mocked(getSaveStatus).mockResolvedValue(false);
  vi.mocked(saveGame).mockResolvedValue(undefined);
  vi.mocked(unsaveGame).mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SaveGameButton", () => {
  it("asks a signed-out player to sign in", async () => {
    render(<SaveGameButton gameId="game-1" currentUserId={null} />);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect((await screen.findByRole("status")).textContent).toBe("Sign in to save this game.");
    expect(saveGame).not.toHaveBeenCalled();
  });

  it("shows Saved when the game is already in the library", async () => {
    vi.mocked(getSaveStatus).mockResolvedValue(true);

    render(<SaveGameButton gameId="game-1" currentUserId="user-1" />);

    expect(await screen.findByRole("button", { name: "Saved" })).toBeTruthy();
    expect(getSaveStatus).toHaveBeenCalledWith("game-1", "user-1");
  });

  it("saves, then removes, and the label follows", async () => {
    render(<SaveGameButton gameId="game-1" currentUserId="user-1" />);

    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(await screen.findByRole("button", { name: "Saved" })).toBeTruthy();
    expect(saveGame).toHaveBeenCalledWith("game-1", "user-1");

    fireEvent.click(screen.getByRole("button", { name: "Saved" }));
    expect(await screen.findByRole("button", { name: "Save" })).toBeTruthy();
    expect(unsaveGame).toHaveBeenCalledWith("game-1", "user-1");
  });

  it("is a toggle button that reports its pressed state", async () => {
    render(<SaveGameButton gameId="game-1" currentUserId="user-1" />);

    const button = await screen.findByRole("button", { name: "Save" });
    await vi.waitFor(() => expect(button.getAttribute("aria-busy")).toBe("false"));
    expect(button.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(button);
    const saved = await screen.findByRole("button", { name: "Saved" });
    expect(saved.getAttribute("aria-pressed")).toBe("true");
  });
});
