// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import ClipGameLink from "./clip-game-link";
import { reportClipClickThrough } from "@/lib/clipAnalytics";

vi.mock("@/lib/clipAnalytics", () => ({ reportClipClickThrough: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ClipGameLink", () => {
  it("links to the game page and records a click-through", () => {
    const onClick = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
    render(
      <ClipGameLink clipId="clip-1" gameId="game-9" source="feed" onClick={onClick}>
        Boss fight
      </ClipGameLink>
    );

    const link = screen.getByRole("link", { name: "Boss fight" });
    expect(link.getAttribute("href")).toBe("/game/game-9");
    fireEvent.click(link);

    expect(reportClipClickThrough).toHaveBeenCalledWith("clip-1", "feed");
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("still navigates when the beacon throws", () => {
    vi.mocked(reportClipClickThrough).mockImplementation(() => {
      throw new Error("boom");
    });
    const onClick = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
    render(
      <ClipGameLink clipId="clip-1" gameId="game-9" source="modal" onClick={onClick}>
        View game page
      </ClipGameLink>
    );

    fireEvent.click(screen.getByRole("link", { name: "View game page" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
