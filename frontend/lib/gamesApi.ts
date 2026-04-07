const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface Game {
  game_id: string;
  developer_id: string;
  title: string;
  description: string | null;
  platform: string;
  demo_url: string | null;
  status: string;
  created_at: string;
}

export interface GameCreate {
  title: string;
  description?: string;
  platform: string;
  demo_url?: string;
  status?: string;
}

function authHeaders(developerId: string): Record<string, string> {
  return { "X-Developer-Id": developerId };
}

export async function createGame(
  developerId: string,
  data: GameCreate,
): Promise<Game> {
  const res = await fetch(`${API_BASE}/games/`, {
    method: "POST",
    headers: { ...authHeaders(developerId), "Content-Type": "application/json" },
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
  const res = await fetch(`${API_BASE}/games/${gameId}`);
  if (!res.ok) throw new Error(`Game not found (${res.status})`);
  return res.json() as Promise<Game>;
}

export interface GameSearchResult {
  game_id: string;
  developer_id: string;
  title: string;
  description: string | null;
  platform: string;
  demo_url: string | null;
  status: string;
  created_at: string;
  developer_username: string;
  studio_name: string | null;
}

export async function searchGames(
  q?: string,
  platform?: string,
): Promise<GameSearchResult[]> {
  const url = new URL(`${API_BASE}/games/search`);
  if (q) url.searchParams.set("q", q);
  if (platform) url.searchParams.set("platform", platform);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  return res.json() as Promise<GameSearchResult[]>;
}
