import { authHeaders } from "./auth";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface PendingGame {
  game_id: string;
  developer_id: string;
  title: string;
  description: string | null;
  platform: string;
  demo_url: string | null;
  status: string;
  approval_status: string;
  rejection_reason: string | null;
  created_at: string;
  developer_username: string;
  studio_name: string | null;
}

export interface PendingClip {
  clip_id: string;
  game_id: string;
  developer_id: string;
  title: string;
  playback_url: string;
  file_size_bytes: number;
  duration_seconds: number | null;
  status: string;
  uploaded_at: string;
  game_title: string;
  developer_username: string;
}

/**
 * Get all games pending approval (signed-in admin only)
 */
export async function getPendingGames(): Promise<PendingGame[]> {
  const res = await fetch(`${API_BASE}/admin/games/pending`, {
    headers: authHeaders(),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to fetch pending games (${res.status})`);
  }

  return res.json() as Promise<PendingGame[]>;
}

/**
 * Approve a pending game
 * @param gameId - The game's UUID
 */
export async function approveGame(gameId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/admin/games/${gameId}/approve`, {
    method: "POST",
    headers: authHeaders(),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to approve game (${res.status})`);
  }
}

/**
 * Reject a pending game with a reason
 * @param gameId - The game's UUID
 * @param reason - The rejection reason
 */
export async function rejectGame(gameId: string, reason: string): Promise<void> {
  const res = await fetch(`${API_BASE}/admin/games/${gameId}/reject`, {
    method: "POST",
    headers: {
      ...authHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ rejection_reason: reason }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to reject game (${res.status})`);
  }
}

/**
 * Get all clips pending approval
 */
export async function getPendingClips(): Promise<PendingClip[]> {
  const res = await fetch(`${API_BASE}/admin/clips/pending`, {
    headers: authHeaders(),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to fetch pending clips (${res.status})`);
  }

  return res.json() as Promise<PendingClip[]>;
}

/**
 * Approve a pending clip
 * @param clipId - The clip's UUID
 */
export async function approveClip(clipId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/admin/clips/${clipId}/approve`, {
    method: "POST",
    headers: authHeaders(),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to approve clip (${res.status})`);
  }
}

/**
 * Reject a pending clip with a reason
 * @param clipId - The clip's UUID
 * @param reason - The rejection reason
 */
export async function rejectClip(clipId: string, reason: string): Promise<void> {
  const res = await fetch(`${API_BASE}/admin/clips/${clipId}/reject`, {
    method: "POST",
    headers: {
      ...authHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ rejection_reason: reason }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to reject clip (${res.status})`);
  }
}
