// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ClipLikeButton from "./clip-like-button";
import { saveSession } from "../../lib/auth";
import { likeClip, unlikeClip, type ClipLikeState } from "../../lib/clipLikesApi";

vi.mock("../../lib/clipLikesApi", () => ({
  likeClip: vi.fn(),
  unlikeClip: vi.fn(),
  NotSignedInError: class NotSignedInError extends Error {},
}));

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function clickWhenReady(name: string) {
  await screen.findByRole("button", { name });
  await waitFor(() => {
    expect(screen.getByRole("button", { name }).getAttribute("aria-disabled")).not.toBe("true");
  });
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("ClipLikeButton", () => {
  it("asks a signed-out gamer to sign in and does not call the API", async () => {
    render(<ClipLikeButton clipId="clip-1" likeCount={2} liked={false} />);

    await clickWhenReady("Like, 2 likes");

    expect((await screen.findByRole("status")).textContent).toBe(
      "Log in to like this clip.",
    );
    expect(likeClip).not.toHaveBeenCalled();
    expect(unlikeClip).not.toHaveBeenCalled();
  });

  it("shows the like immediately, then the count the server returns", async () => {
    saveSession({
      access_token: "test-token",
      token_type: "bearer",
      expires_in: 3600,
      user: { user_id: "alice", username: "alice", email: "alice@ludera.dev", role: "player", roles: ["player"] },
    });
    let resolveLike: (value: ClipLikeState) => void = () => {};
    vi.mocked(likeClip).mockImplementation(
      () => new Promise((resolve) => {
        resolveLike = resolve;
      }),
    );

    render(<ClipLikeButton clipId="clip-1" likeCount={0} liked={false} />);
    await clickWhenReady("Like, 0 likes");

    expect(await screen.findByRole("button", { name: "Unlike, 1 like" })).toBeTruthy();
    expect(likeClip).toHaveBeenCalledWith("clip-1");

    resolveLike({ clip_id: "clip-1", liked: true, like_count: 8 });
    expect(await screen.findByRole("button", { name: "Unlike, 8 likes" })).toBeTruthy();
  });

  it("puts the count back when the like request fails", async () => {
    saveSession({
      access_token: "test-token",
      token_type: "bearer",
      expires_in: 3600,
      user: { user_id: "alice", username: "alice", email: "alice@ludera.dev", role: "player", roles: ["player"] },
    });
    vi.mocked(likeClip).mockRejectedValue(new Error("Couldn't like that clip"));

    render(<ClipLikeButton clipId="clip-1" likeCount={4} liked={false} />);
    await clickWhenReady("Like, 4 likes");

    expect((await screen.findByRole("status")).textContent).toBe("Couldn't like that clip");
    expect(screen.getByRole("button", { name: "Like, 4 likes" })).toBeTruthy();
  });

  it("unlikes and lowers the count", async () => {
    saveSession({
      access_token: "test-token",
      token_type: "bearer",
      expires_in: 3600,
      user: { user_id: "alice", username: "alice", email: "alice@ludera.dev", role: "player", roles: ["player"] },
    });
    vi.mocked(unlikeClip).mockResolvedValue({
      clip_id: "clip-1",
      liked: false,
      like_count: 3,
    });

    render(<ClipLikeButton clipId="clip-1" likeCount={4} liked />);
    await clickWhenReady("Unlike, 4 likes");

    expect(await screen.findByRole("button", { name: "Like, 3 likes" })).toBeTruthy();
    expect(unlikeClip).toHaveBeenCalledWith("clip-1");
  });
});
