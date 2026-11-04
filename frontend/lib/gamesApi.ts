import type { Genre } from "./genres";
import { authHeaders } from "./auth";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface Game {
  game_id: string;
  developer_id: string;
  title: string;
  description: string | null;
  platform: string;
  /** Null for games created before genres existed */
  genre: string | null;
  demo_url: string | null;
  cover_image_url: string | null;
  status: string;
  created_at: string;
  approval_status: string;
  rejection_reason: string | null;
  /** Populated by GET /games/{id}; null on list/create/resubmit responses. */
  developer_username: string | null;
  /** Populated by GET /games/{id}; null on list/create/resubmit responses. */
  studio_name: string | null;
}

export interface GameCreate {
  title: string;
  description?: string;
  platform: string;
  genre: Genre;
  demo_url?: string;
  cover_image_url?: string;
  status?: string;
}

/** Create a game owned by the signed-in developer. */
export async function createGame(data: GameCreate): Promise<Game> {
  const res = await fetch(`${API_BASE}/games/`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to create game (${res.status})`);
  }
  return res.json() as Promise<Game>;
}

export async function listGames(developerId?: string): Promise<Game[]> {
  const url = new URL(`${API_BASE}/games/`);
  if (developerId) url.searchParams.set("developer_id", developerId);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Failed to load games (${res.status})`);
  return res.json() as Promise<Game[]>;
}

export async function getGame(gameId: string): Promise<Game> {
  // Send the token when signed in so owning developers can still fetch their
  // own pending/rejected games (everyone else gets 404 on those).
  const res = await fetch(`${API_BASE}/games/${gameId}`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`Game not found (${res.status})`);
  return res.json() as Promise<Game>;
}

/** The signed-in developer's games, in any approval state. */
export async function getMyGames(): Promise<Game[]> {
  const res = await fetch(`${API_BASE}/games/my`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load your games (${res.status})`);
  return res.json() as Promise<Game[]>;
}

export async function resubmitGame(gameId: string): Promise<Game> {
  const res = await fetch(`${API_BASE}/games/${gameId}/resubmit`, {
    method: "POST",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to resubmit game (${res.status})`);
  }
  return res.json() as Promise<Game>;
}

export interface GameSearchResult {
  game_id: string;
  developer_id: string;
  title: string;
  description: string | null;
  platform: string;
  genre: string | null;
  demo_url: string | null;
  cover_image_url: string | null;
  status: string;
  created_at: string;
  developer_username: string;
  studio_name: string | null;
}

export async function searchGames(
  q?: string,
  platform?: string,
  genre?: Genre,
): Promise<GameSearchResult[]> {
  const url = new URL(`${API_BASE}/games/search`);
  if (q) url.searchParams.set("q", q);
  if (platform) url.searchParams.set("platform", platform);
  if (genre) url.searchParams.set("genre", genre);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  return res.json() as Promise<GameSearchResult[]>;
}
