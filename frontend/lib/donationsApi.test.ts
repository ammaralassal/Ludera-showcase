import { afterEach, describe, expect, it, vi } from "vitest";

import {
  formatMoney,
  fundingPercent,
  parseDollars,
  startDonation,
} from "./donationsApi";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("donationsApi helpers", () => {
  it("formats cents as dollars", () => {
    expect(formatMoney(2_500)).toBe("$25");
    expect(formatMoney(1_250)).toBe("$12.50");
    expect(formatMoney(100_000_000)).toBe("$1,000,000");
  });

  it("caps the progress percent at 100 and handles no goal", () => {
    expect(fundingPercent(25_000, 100_000)).toBe(25);
    expect(fundingPercent(250_000, 100_000)).toBe(100);
    expect(fundingPercent(5_000, null)).toBe(0);
  });

  it("parses dollar input into cents", () => {
    expect(parseDollars("25")).toBe(2_500);
    expect(parseDollars("$1,000.5")).toBe(100_050);
    expect(parseDollars("12.345")).toBeNull();
    expect(parseDollars("abc")).toBeNull();
    expect(parseDollars("0")).toBeNull();
  });
});

describe("startDonation", () => {
  it("posts the amount and returns the Checkout URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ donation_id: "d-1", checkout_url: "https://checkout.stripe.test/x" }), {
        status: 201,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(startDonation("game-1", 2_500)).resolves.toBe("https://checkout.stripe.test/x");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/games\/game-1\/donations\/checkout$/);
    expect(JSON.parse(init.body)).toEqual({ amount_cents: 2_500 });
  });

  it("surfaces the API's error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "Donations are not available right now." }), { status: 503 }),
      ),
    );

    await expect(startDonation("game-1", 2_500)).rejects.toThrow("Donations are not available right now.");
  });
});
