/**
 * clipAnalytics.ts
 *
 * Clip analytics (CAP-52, backend/routers/analytics.py):
 * - reportClipView: one view per clip per browser tab session.
 * - reportClipClickThrough: a viewer followed a clip to /game/[gameId].
 * - fetchStudioAnalytics: the signed-in developer's own report.
 *
 * The two beacons are fire-and-forget: they never throw, never block
 * playback or navigation, and use keepalive so they survive a page change.
 */

import { authHeaders, handleUnauthorized } from "./auth";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const SESSION_KEY = "ludera_view_session";
const VIEWED_KEY = "ludera_viewed_clips";

export type ClickThroughSource = "feed" | "homepage" | "modal" | "other";

export interface AnalyticsTotals {
  games: number;
  clips: number;
  views: number;
  likes: number;
  watch_seconds: number;
  click_throughs: number;
  click_through_rate: number | null;
  /** Donations (CAP-53): completed donations only. */
  raised_cents: number;
  donations: number;
  donors: number;
}

export interface GameAnalytics {
  game_id: string;
  title: string;
  approval_status: string;
  clips: number;
  views: number;
  likes: number;
  watch_seconds: number;
  click_throughs: number;
  funding_goal_cents: number | null;
  raised_cents: number;
  donations: number;
  donors: number;
}

export interface RecentDonation {
  donation_id: string;
  game_id: string;
  game_title: string;
  donor_username: string | null;
  amount_cents: number;
  completed_at: string | null;
}

export interface ClipAnalytics {
  clip_id: string;
  game_id: string;
  game_title: string;
  title: string;
  status: string;
  playback_url: string;
  duration_seconds: number | null;
  uploaded_at: string;
  views: number;
  likes: number;
  watch_seconds: number;
  click_throughs: number;
  click_through_rate: number | null;
}

export interface StudioAnalytics {
  totals: AnalyticsTotals;
  games: GameAnalytics[];
  clips: ClipAnalytics[];
  recent_donations: RecentDonation[];
}

export class NotSignedInError extends Error {}
export class NotDeveloperError extends Error {}

// ─── Beacons ─────────────────────────────────────────────────────────────────

function beaconHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    Object.assign(headers, authHeaders());
  } catch {
    // Storage can throw in private mode. The event still counts as anonymous.
  }
  return headers;
}

function send(path: string, body: unknown): void {
  try {
    void fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: beaconHeaders(),
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // fetch missing or throwing must not break the page.
  }
}

function randomId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID().replace(/-/g, "");
    }
  } catch {
    // fall through
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

// In-memory fallbacks for when sessionStorage is unavailable.
let memorySession: string | null = null;
const memoryViewed = new Set<string>();

/** Random id for this tab. Lives in sessionStorage, so a new tab is a new session. */
export function viewSessionId(): string {
  try {
    const stored = sessionStorage.getItem(SESSION_KEY);
    if (stored) return stored;
    const created = randomId();
    sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    memorySession ??= randomId();
    return memorySession;
  }
}

function markViewed(clipId: string): boolean {
  if (memoryViewed.has(clipId)) return false;
  memoryViewed.add(clipId);
  try {
    const seen = new Set<string>(JSON.parse(sessionStorage.getItem(VIEWED_KEY) ?? "[]"));
    if (seen.has(clipId)) return false;
    seen.add(clipId);
    sessionStorage.setItem(VIEWED_KEY, JSON.stringify([...seen]));
  } catch {
    // The server dedupes on (clip, session) anyway.
  }
  return true;
}

/**
 * Count a view when playback starts. Repeat calls for the same clip in this
 * session send nothing; the backend also ignores a repeat (clip, session).
 */
export function reportClipView(clipId: string): void {
  if (!clipId || !markViewed(clipId)) return;
  send(`/videos/${encodeURIComponent(clipId)}/view`, { session_id: viewSessionId() });
}

/** Record a clip -> game page click. Call from the link's onClick; never awaits. */
export function reportClipClickThrough(clipId: string, source: ClickThroughSource): void {
  if (!clipId) return;
  send(`/videos/${encodeURIComponent(clipId)}/click-through`, { source });
}

/** Test helper: forget in-memory state between tests. */
export function resetClipAnalyticsMemory(): void {
  memorySession = null;
  memoryViewed.clear();
}

// ─── Studio report ───────────────────────────────────────────────────────────

export async function fetchStudioAnalytics(): Promise<StudioAnalytics> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/developer/analytics`, {
      headers: authHeaders(),
      cache: "no-store",
    });
  } catch {
    throw new Error("Can't reach the Ludera server. Check your connection and try again.");
  }
  if (res.ok) return res.json() as Promise<StudioAnalytics>;
  if (res.status === 401) {
    handleUnauthorized();
    throw new NotSignedInError("Sign in to see your analytics.");
  }
  if (res.status === 403) {
    throw new NotDeveloperError("You need a developer account to see analytics.");
  }
  const body = await res.json().catch(() => null);
  const detail = typeof body?.detail === "string" ? body.detail : null;
  throw new Error(detail ?? `Couldn't load analytics (${res.status})`);
}

// ─── Formatting ──────────────────────────────────────────────────────────────

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const whole = new Intl.NumberFormat("en-US");
const percentSmall = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
const percentLarge = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });

/** 950 -> "950", 1234 -> "1,234", 18400 -> "18.4K". */
export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return "0";
  return Math.abs(n) >= 10_000 ? compact.format(n) : whole.format(Math.round(n));
}

/** Seconds as "0s", "45s", "3m 20s", "1h 4m". */
export function formatWatchTime(seconds: number): string {
  const total = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  if (total < 60) return `${total}s`;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return minutes > 0 ? `${whole.format(hours)}h ${minutes}m` : `${whole.format(hours)}h`;
  const secs = total % 60;
  return secs > 0 ? `${minutes}m ${secs}s` : `${minutes}m`;
}

/** 0.4567 -> "45.7%", null -> "—" (no views yet). */
export function formatRate(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) return "—";
  return (rate < 0.1 ? percentSmall : percentLarge).format(rate);
}
