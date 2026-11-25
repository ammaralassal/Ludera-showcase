/**
 * donationsApi.ts
 *
 * Donations toward a game's funding goal (CAP-53, backend/routers/donations.py).
 * Payments run through Stripe Checkout in TEST mode: the backend creates the
 * Checkout session and the browser is sent to Stripe's hosted page, so the
 * frontend needs no Stripe key. Amounts are integer cents.
 */

import { authHeaders } from "./auth";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export const MIN_DONATION_CENTS = 100;
export const MAX_DONATION_CENTS = 1_000_000;

export interface FundingSummary {
  game_id: string;
  goal_cents: number | null;
  raised_cents: number;
  donations: number;
  donors: number;
  currency: string;
  /** False when the server has no Stripe test key. */
  donations_enabled: boolean;
}

export interface DonationConfirmation {
  donation_id: string;
  game_id: string;
  amount_cents: number;
  status: "pending" | "completed";
}

async function errorFrom(res: Response, fallback: string): Promise<Error> {
  const body = await res.json().catch(() => ({}));
  const detail = body?.detail;
  if (typeof detail === "string") return new Error(detail);
  if (Array.isArray(detail) && detail[0]?.msg) return new Error(String(detail[0].msg));
  return new Error(`${fallback} (${res.status})`);
}

export async function getFunding(gameId: string): Promise<FundingSummary> {
  const res = await fetch(`${API_BASE}/games/${gameId}/funding`, { headers: authHeaders() });
  if (!res.ok) throw await errorFrom(res, "Failed to load funding");
  return res.json() as Promise<FundingSummary>;
}

/** Owner only. `goalCents` null removes the goal. */
export async function setFundingGoal(
  gameId: string,
  goalCents: number | null,
): Promise<FundingSummary> {
  const res = await fetch(`${API_BASE}/games/${gameId}/funding-goal`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ goal_cents: goalCents }),
  });
  if (!res.ok) throw await errorFrom(res, "Failed to save the goal");
  return res.json() as Promise<FundingSummary>;
}

/** Start a Stripe Checkout session. Returns the hosted Checkout URL. */
export async function startDonation(gameId: string, amountCents: number): Promise<string> {
  const res = await fetch(`${API_BASE}/games/${gameId}/donations/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ amount_cents: amountCents }),
  });
  if (!res.ok) throw await errorFrom(res, "Failed to start the donation");
  const body = (await res.json()) as { checkout_url: string };
  return body.checkout_url;
}

/** After Stripe sends the player back: record the payment if it went through. */
export async function confirmDonation(sessionId: string): Promise<DonationConfirmation> {
  const res = await fetch(`${API_BASE}/donations/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId }),
  });
  if (!res.ok) throw await errorFrom(res, "Failed to confirm the donation");
  return res.json() as Promise<DonationConfirmation>;
}

// ─── Formatting ──────────────────────────────────────────────────────────────

export function formatMoney(cents: number, currency = "usd"): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/** Percent of the goal raised, 0 to 100 (the bar never overflows). */
export function fundingPercent(raisedCents: number, goalCents: number | null): number {
  if (!goalCents || goalCents <= 0) return 0;
  return Math.min(100, Math.floor((raisedCents / goalCents) * 100));
}

/** "25", "25.5", "$1,000" → cents. Null when the text is not a positive amount. */
export function parseDollars(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 0 ? cents : null;
}
