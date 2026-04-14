const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface GameWithDeveloper {
  game_id: string;
  developer_id: string;
  title: string;
  description: string | null;
  platform: string;
  demo_url: string | null;
  cover_image_url: string | null;
  status: string;
  created_at: string;
  developer_username: string;
  studio_name: string | null;
  clip_count: number;
}

export interface ClipWithGame {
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

export interface DeveloperCard {
  user_id: string;
  username: string;
  studio_name: string;
  bio: string | null;
  avatar_url: string | null;
}

export interface HomepageData {
  hero_carousel: GameWithDeveloper[];
  trending_clips: ClipWithGame[];
  new_and_trending: GameWithDeveloper[];
  recently_added: GameWithDeveloper[];
  featured_developers: DeveloperCard[];
  categories: string[];
}

export async function fetchHomepage(): Promise<HomepageData> {
  const res = await fetch(`${API_BASE}/homepage`);
  if (!res.ok) throw new Error(`Failed to load homepage (${res.status})`);
  return res.json() as Promise<HomepageData>;
}
