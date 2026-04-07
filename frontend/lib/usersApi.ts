const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface UserProfile {
  user_id: string;
  username: string;
  email: string;
  is_active: boolean;
  created_at: string;
}

export interface DeveloperProfile {
  profile_id: string;
  user_id: string;
  studio_name: string;
  bio: string | null;
  steam_url: string | null;
  itch_url: string | null;
  twitter_url: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  created_at: string;
}

export async function getUser(username: string): Promise<UserProfile> {
  const res = await fetch(`${API_BASE}/users/${username}`);
  if (!res.ok) throw new Error(`User not found (${res.status})`);
  return res.json() as Promise<UserProfile>;
}

export async function getDeveloperProfile(
  username: string
): Promise<DeveloperProfile | null> {
  const res = await fetch(`${API_BASE}/profiles/${username}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to load developer profile (${res.status})`);
  return res.json() as Promise<DeveloperProfile>;
}
