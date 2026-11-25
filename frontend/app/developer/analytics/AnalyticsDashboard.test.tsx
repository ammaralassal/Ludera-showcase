// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import AnalyticsDashboard from "./AnalyticsDashboard";
import type { ClipAnalytics, StudioAnalytics } from "@/lib/clipAnalytics";

afterEach(cleanup);

function clip(overrides: Partial<ClipAnalytics>): ClipAnalytics {
  return {
    clip_id: "c",
    game_id: "g-1",
    game_title: "Skyward",
    title: "Clip",
    status: "active",
    playback_url: "https://example.com/clip.mp4",
    duration_seconds: 30,
    uploaded_at: "2026-10-01T12:00:00",
    views: 0,
    likes: 0,
    watch_seconds: 0,
    click_throughs: 0,
    click_through_rate: null,
    ...overrides,
  };
}

const report: StudioAnalytics = {
  totals: {
    games: 2,
    clips: 3,
    views: 18_400,
    likes: 312,
    watch_seconds: 3840,
    click_throughs: 920,
    click_through_rate: 0.05,
    raised_cents: 7_500,
    donations: 3,
    donors: 2,
  },
  games: [
    { game_id: "g-1", title: "Skyward", approval_status: "approved", clips: 3, views: 18_400, likes: 312, watch_seconds: 3840, click_throughs: 920, funding_goal_cents: 30_000, raised_cents: 7_500, donations: 3, donors: 2 },
    { game_id: "g-2", title: "Quiet Game", approval_status: "approved", clips: 0, views: 0, likes: 0, watch_seconds: 0, click_throughs: 0, funding_goal_cents: null, raised_cents: 0, donations: 0, donors: 0 },
  ],
  clips: [
    clip({ clip_id: "a", title: "Mid", views: 400, likes: 12, click_throughs: 40, click_through_rate: 0.1 }),
    clip({ clip_id: "b", title: "Top", views: 18_000, likes: 300, watch_seconds: 3840, click_throughs: 880, click_through_rate: 0.0489 }),
    clip({ clip_id: "c", title: "Silent", status: "pending_approval" }),
  ],
  recent_donations: [
    { donation_id: "d-1", game_id: "g-1", game_title: "Skyward", donor_username: "alice", amount_cents: 5_000, completed_at: "2026-11-20T10:00:00" },
    { donation_id: "d-2", game_id: "g-1", game_title: "Skyward", donor_username: null, amount_cents: 1_250, completed_at: "2026-11-19T10:00:00" },
  ],
};

function rowTitles() {
  const table = screen.getByRole("table");
  return within(table)
    .getAllByRole("rowheader")
    .map((cell) => within(cell).getAllByText(/./)[0].textContent);
}

describe("AnalyticsDashboard", () => {
  it("shows a loading state", () => {
    render(<AnalyticsDashboard state={{ status: "loading" }} />);

    expect(screen.getByRole("status").textContent).toMatch(/Loading analytics/);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows an error with a retry button", () => {
    const onRetry = vi.fn();
    render(
      <AnalyticsDashboard state={{ status: "error", message: "Database is down" }} onRetry={onRetry} />
    );

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toMatch(/Couldn.t load your analytics/);
    expect(alert.textContent).toMatch(/Database is down/);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders studio totals with formatted numbers", () => {
    render(<AnalyticsDashboard state={{ status: "ready", data: report }} />);

    const totals = screen.getByRole("region", { name: "Studio totals" });
    expect(totals.textContent).toContain("18.4K");
    expect(totals.textContent).toContain("312");
    expect(totals.textContent).toContain("1h 4m");
    expect(totals.textContent).toContain("920");
    expect(totals.textContent).toContain("5% of views");
    expect(totals.textContent).toContain("2 games");
  });

  it("lists clips by views, highest first, and re-sorts from the header", () => {
    render(<AnalyticsDashboard state={{ status: "ready", data: report }} />);

    expect(rowTitles()).toEqual(["Top", "Mid", "Silent"]);
    const viewsHeader = screen.getByRole("columnheader", { name: /Views/ });
    expect(viewsHeader.getAttribute("aria-sort")).toBe("descending");

    fireEvent.click(within(viewsHeader).getByRole("button"));
    expect(viewsHeader.getAttribute("aria-sort")).toBe("ascending");
    expect(rowTitles()).toEqual(["Silent", "Mid", "Top"]);

    fireEvent.click(screen.getByRole("button", { name: /CTR/ }));
    expect(rowTitles()).toEqual(["Mid", "Top", "Silent"]);
  });

  it("shows zeros, not errors, for a clip and a game with no traffic", () => {
    render(<AnalyticsDashboard state={{ status: "ready", data: report }} />);

    const silent = screen.getByRole("row", { name: /Silent/ });
    const cells = within(silent).getAllByRole("cell").map((c) => c.textContent);
    expect(cells).toEqual(["Skyward", "0", "0", "0s", "0", "—No views yet"]);
    expect(within(silent).getByText("In review")).toBeTruthy();

    const games = screen.getByRole("region", { name: "By game" });
    expect(within(games).getByText("Quiet Game")).toBeTruthy();
    expect(within(games).getByText("0 clips")).toBeTruthy();
  });

  it("shows an empty state for a studio with no clips", () => {
    const empty: StudioAnalytics = {
      totals: { games: 1, clips: 0, views: 0, likes: 0, watch_seconds: 0, click_throughs: 0, click_through_rate: null, raised_cents: 0, donations: 0, donors: 0 },
      games: [report.games[1]],
      clips: [],
      recent_donations: [],
    };
    render(<AnalyticsDashboard state={{ status: "ready", data: empty }} />);

    expect(screen.getByText("No clips yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Upload a clip" }).getAttribute("href")).toBe(
      "/developer/clips"
    );
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("region", { name: "Studio totals" }).textContent).toContain("No views yet");
    expect(screen.getByRole("region", { name: "Donations" }).textContent).toContain("No funding goals yet");
  });

  it("shows donations: totals, progress per funded game and the latest donations", () => {
    render(<AnalyticsDashboard state={{ status: "ready", data: report }} />);

    const donations = screen.getByRole("region", { name: "Donations" });
    expect(donations.textContent).toContain("$75");
    expect(donations.textContent).toContain("2");

    const funded = within(donations).getByRole("list", { name: "Funding by game" });
    expect(within(funded).getByText("Skyward")).toBeTruthy();
    expect(within(funded).queryByText("Quiet Game")).toBeNull();
    expect(within(funded).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("25");

    const latest = within(donations).getByRole("list", { name: "Latest donations" });
    expect(latest.textContent).toContain("alice");
    expect(latest.textContent).toContain("$50");
    expect(latest.textContent).toContain("$12.50");
    expect(latest.textContent).toContain("A former player");
  });
});
