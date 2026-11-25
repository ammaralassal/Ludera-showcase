// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import FundingCard from "./funding-card";
import {
  confirmDonation,
  getFunding,
  setFundingGoal,
  startDonation,
  type FundingSummary,
} from "../../lib/donationsApi";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("../../lib/donationsApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/donationsApi")>();
  return {
    ...actual,
    getFunding: vi.fn(),
    setFundingGoal: vi.fn(),
    startDonation: vi.fn(),
    confirmDonation: vi.fn(),
  };
});

function summary(overrides: Partial<FundingSummary> = {}): FundingSummary {
  return {
    game_id: "game-1",
    goal_cents: 100_000,
    raised_cents: 25_000,
    donations: 4,
    donors: 3,
    currency: "usd",
    donations_enabled: true,
    ...overrides,
  };
}

const assign = vi.fn();

beforeEach(() => {
  vi.mocked(getFunding).mockResolvedValue(summary());
  vi.stubGlobal("location", { ...window.location, assign });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("FundingCard", () => {
  it("shows the goal, the amount raised and a progress bar", async () => {
    render(<FundingCard gameId="game-1" isOwner={false} currentUserId="u-1" />);

    const bar = await screen.findByRole("progressbar", { name: "Funding progress" });
    expect(bar.getAttribute("aria-valuenow")).toBe("25");
    expect(screen.getByText("$250")).toBeTruthy();
    expect(screen.getByText(/raised of \$1,000 goal/)).toBeTruthy();
    expect(screen.getByText(/3 backers/)).toBeTruthy();
  });

  it("renders nothing for a visitor when the game has no goal", async () => {
    vi.mocked(getFunding).mockResolvedValue(summary({ goal_cents: null, raised_cents: 0 }));
    const { container } = render(<FundingCard gameId="game-1" isOwner={false} currentUserId={null} />);

    await waitFor(() => expect(getFunding).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("asks a signed-out player to sign in", async () => {
    render(<FundingCard gameId="game-1" isOwner={false} currentUserId={null} />);

    const link = await screen.findByRole("link", { name: "Sign in to donate" });
    expect(link.getAttribute("href")).toBe("/login");
  });

  it("disables donating when Stripe is not configured", async () => {
    vi.mocked(getFunding).mockResolvedValue(summary({ donations_enabled: false }));
    render(<FundingCard gameId="game-1" isOwner={false} currentUserId="u-1" />);

    const button = await screen.findByRole("button", { name: "Donate" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Donations are not available right now.")).toBeTruthy();
  });

  it("sends a signed-in player to Stripe Checkout with the chosen amount", async () => {
    vi.mocked(startDonation).mockResolvedValue("https://checkout.stripe.test/cs_1");
    render(<FundingCard gameId="game-1" isOwner={false} currentUserId="u-1" />);

    fireEvent.click(await screen.findByRole("button", { name: "$25" }));
    fireEvent.click(screen.getByRole("button", { name: "Donate $25" }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://checkout.stripe.test/cs_1"));
    expect(startDonation).toHaveBeenCalledWith("game-1", 2_500);
  });

  it("shows a pending button and locks the amount while Checkout opens", async () => {
    vi.mocked(startDonation).mockReturnValue(new Promise(() => {}));
    render(<FundingCard gameId="game-1" isOwner={false} currentUserId="u-1" />);

    fireEvent.click(await screen.findByRole("button", { name: "Donate $10" }));

    const pending = await screen.findByRole("button", { name: "Opening checkout…" });
    expect((pending as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Donation amount in dollars") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "$25" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("lets the player dismiss the return notice", async () => {
    const onReturnHandled = vi.fn();
    render(
      <FundingCard
        gameId="game-1"
        isOwner={false}
        currentUserId="u-1"
        returnStatus="cancelled"
        onReturnHandled={onReturnHandled}
      />,
    );

    expect((await screen.findByRole("status")).textContent).toMatch(/You were not charged/);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("rejects an amount under the minimum without calling the API", async () => {
    render(<FundingCard gameId="game-1" isOwner={false} currentUserId="u-1" />);

    fireEvent.change(await screen.findByLabelText("Donation amount in dollars"), {
      target: { value: "0.5" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Donate/ }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/from \$1 to \$10,000/);
    expect(startDonation).not.toHaveBeenCalled();
  });

  it("confirms the donation on return from Checkout and refreshes the total", async () => {
    vi.mocked(confirmDonation).mockResolvedValue({
      donation_id: "d-1",
      game_id: "game-1",
      amount_cents: 2_500,
      status: "completed",
    });
    vi.mocked(getFunding)
      .mockResolvedValueOnce(summary())
      .mockResolvedValueOnce(summary({ raised_cents: 27_500 }));
    const onReturnHandled = vi.fn();

    render(
      <FundingCard
        gameId="game-1"
        isOwner={false}
        currentUserId="u-1"
        returnStatus="success"
        returnSessionId="cs_test_1"
        onReturnHandled={onReturnHandled}
      />,
    );

    expect((await screen.findByRole("status")).textContent).toMatch(/\$25 donation was received/);
    expect(confirmDonation).toHaveBeenCalledWith("cs_test_1");
    expect(await screen.findByText("$275")).toBeTruthy();
    expect(onReturnHandled).toHaveBeenCalled();
  });

  it("lets the owner set a goal", async () => {
    vi.mocked(getFunding).mockResolvedValue(summary({ goal_cents: null, raised_cents: 0 }));
    vi.mocked(setFundingGoal).mockResolvedValue(summary({ goal_cents: 500_000, raised_cents: 0 }));
    render(<FundingCard gameId="game-1" isOwner currentUserId="dev-1" />);

    fireEvent.click(await screen.findByRole("button", { name: "Set a funding goal" }));
    fireEvent.change(screen.getByLabelText("Goal in dollars"), { target: { value: "5,000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save goal" }));

    await waitFor(() => expect(setFundingGoal).toHaveBeenCalledWith("game-1", 500_000));
    expect(await screen.findByText(/raised of \$5,000 goal/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit goal" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Donate/ })).toBeNull();
  });
});
