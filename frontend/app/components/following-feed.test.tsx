// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import FeedTabs, { parseFeedTab } from "./feed-tabs";
import FollowingFeedStatus from "./following-feed-status";

afterEach(() => {
  cleanup();
});

describe("FeedTabs", () => {
  it("shows a Following tab next to the main feed tab", () => {
    render(<FeedTabs active="for-you" onSelect={() => {}} />);

    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["For you", "Following"]);
    expect(screen.getByRole("tab", { name: "For you" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Following" }).getAttribute("aria-selected")).toBe("false");
  });

  it("selecting Following reports it", () => {
    const onSelect = vi.fn();
    render(<FeedTabs active="for-you" onSelect={onSelect} />);

    fireEvent.click(screen.getByRole("tab", { name: "Following" }));

    expect(onSelect).toHaveBeenCalledWith("following");
  });

  it("reads the tab from the URL, defaulting to the main feed", () => {
    expect(parseFeedTab("following")).toBe("following");
    expect(parseFeedTab(null)).toBe("for-you");
    expect(parseFeedTab("nonsense")).toBe("for-you");
  });
});

describe("FollowingFeedStatus", () => {
  it("with no follows, links to discovery", () => {
    render(<FollowingFeedStatus state="no-follows" />);

    expect(screen.getByText("You're not following any developers yet")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Discover games" });
    expect(link.getAttribute("href")).toBe("/");
  });

  it("with follows but no content, says nothing is new yet", () => {
    render(<FollowingFeedStatus state="no-content" />);

    expect(screen.getByText("Nothing new yet")).toBeTruthy();
  });

  it("signed out, links to sign in", () => {
    render(<FollowingFeedStatus state="signed-out" />);

    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
  });

  it("on error, retries", () => {
    const onRetry = vi.fn();
    render(<FollowingFeedStatus state="error" onRetry={onRetry} />);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetry).toHaveBeenCalled();
  });

  it("renders nothing once the feed has items", () => {
    const { container } = render(<FollowingFeedStatus state="ready" />);

    expect(container.innerHTML).toBe("");
  });
});
