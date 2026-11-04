/**
 * Saved games (Watch Later).
 *
 * The signed-in player is the X-User-Id header, read from
 * localStorage "currentUserId". Swap that header for a bearer token
 * in the same place once JWT auth lands.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface LibraryGame {
  game_id: string;
  title: string;
  cover_image_url: string | null;
  developer_username: string;
  studio_name: string | null;
  saved_at: string;
}

export class NotSignedInError extends Error {}

function authHeaders(userId: string): HeadersInit {
  return { "X-User-Id": userId };
}

async function fail(res: Response, fallback: string): Promise<never> {
  if (res.status === 401) {
    throw new NotSignedInError("Sign in to save this game.");
  }
  const body = await res.json().catch(() => null);
  const detail = typeof body?.detail === "string" ? body.detail : null;
  throw new Error(detail ?? `${fallback} (${res.status})`);
}

export async function listLibrary(userId: string): Promise<LibraryGame[]> {
  const res = await fetch(`${API_BASE}/library`, { headers: authHeaders(userId) });
  if (!res.ok) await fail(res, "Failed to load your library");
  return res.json() as Promise<LibraryGame[]>;
}

export async function getSaveStatus(gameId: string, userId: string): Promise<boolean> {
  const res = await fetch(`${API_BASE}/library/games/${gameId}`, {
    headers: authHeaders(userId),
  });
  if (!res.ok) await fail(res, "Failed to load save status");
  const body = (await res.json()) as { saved: boolean };
  return body.saved;
}

export async function saveGame(gameId: string, userId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/library/games/${gameId}`, {
    method: "PUT",
    headers: authHeaders(userId),
  });
  if (!res.ok) await fail(res, "Failed to save game");
}

export async function unsaveGame(gameId: string, userId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/library/games/${gameId}`, {
    method: "DELETE",
    headers: authHeaders(userId),
  });
  if (!res.ok) await fail(res, "Failed to remove game");
}
