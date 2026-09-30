// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import FollowButton from "./follow-button";
import { followUser, getFollowStatus } from "../../lib/followsApi";

// Replace the real API functions with fakes, so no backend is needed.
vi.mock("../../lib/followsApi", () => ({
  followUser: vi.fn(),
  unfollowUser: vi.fn(),
  getFollowStatus: vi.fn(),
}));

beforeEach(() => {
  // By default, the fake backend says "not following yet".
  vi.mocked(getFollowStatus).mockResolvedValue({ is_following: false });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("FollowButton", () => {
  it("shows nothing when you are looking at your own profile", () => {
    const { container } = render(<FollowButton userId="me" currentUserId="me" />);

    expect(container.innerHTML).toBe("");
  });

  it("shows 'Following' when you already follow the user", async () => {
    vi.mocked(getFollowStatus).mockResolvedValue({ is_following: true });

    render(<FollowButton userId="bob" currentUserId="alice" />);

    expect(await screen.findByRole("button", { name: "Following" })).toBeTruthy();
  });

  it("clicking 'Follow' follows the user and switches to 'Following'", async () => {
    vi.mocked(followUser).mockResolvedValue(undefined);

    render(<FollowButton userId="bob" currentUserId="alice" />);
    fireEvent.click(await screen.findByRole("button", { name: "Follow" }));

    expect(await screen.findByRole("button", { name: "Following" })).toBeTruthy();
    expect(followUser).toHaveBeenCalledWith("bob", "alice");
  });
});