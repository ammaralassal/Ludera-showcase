/**
 * postsApi.ts
 *
 * Types and data layer for developer posts.
 *
 * Currently returns mock data so the feed feature can be developed and tested
 * without a running backend. When the /posts/feed endpoint is ready, replace
 * the body of fetchPostFeed() with a real fetch call — the rest of the
 * codebase stays unchanged.
 *
 * TODO (backend integration):
 *   const res = await fetch(`${API_BASE}/posts/feed?limit=${limit}&offset=${offset}`);
 *   const data = await res.json();
 *   return data.items as Post[];
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PollOption {
  label: string;
  votes: number;
}

export interface PostAuthor {
  studio_name: string; // display name shown on the card
  username: string; // @handle
  avatar_url: string | null;
}

export interface Post {
  post_id: string;
  body: string;
  /** URL for the attached media — image or video thumbnail */
  media_url: string | null;
  /** Declares how to render media_url */
  media_type: "image" | "video" | null;
  /** Present only on poll posts */
  poll: { options: PollOption[] } | null;
  /** ISO 8601 timestamp — used for chronological merge with video feed */
  published_at: string;
  likes_count: number;
  comments_count: number;
  author: PostAuthor;
}

// ─── Mock data ────────────────────────────────────────────────────────────────
// Timestamps computed at module load time so posts always appear "recent"
// and interleave naturally with real DB videos at the top of the feed.

function _hoursAgo(n: number): string {
  return new Date(Date.now() - n * 60 * 60 * 1000).toISOString();
}

const MOCK_POSTS: Post[] = [
  // ── 1. Text post ──────────────────────────────────────────────────────────
  {
    post_id: "mock-post-text",
    body: "Circuit Breaker just crossed 10,000 players. Started as a 48-hour jam entry two years ago — almost didn't ship it.\n\nIf you're sitting on a finished jam game wondering if it's worth it: it is. Ship it.\n\n#indiegames #CircuitBreaker #indiedev",
    media_url: null,
    media_type: null,
    poll: null,
    published_at: _hoursAgo(2),
    likes_count: 1847,
    comments_count: 94,
    author: {
      studio_name: "Neon Games",
      username: "neon_games",
      avatar_url: "https://api.dicebear.com/7.x/initials/svg?seed=Neon",
    },
  },

  // ── 2. Photo post ─────────────────────────────────────────────────────────
  {
    post_id: "mock-post-photo",
    body: "New area reveal — The Crystal Caverns. Dynamic lighting now reacts to everything: torch flicker, bioluminescent fungi, even the player's footsteps disturb the glow pools.\n\nVideo dropping tomorrow. 🌿\n\n#StarfallValley #indiedev",
    media_url:
      "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200&h=675&fit=crop&q=80",
    media_type: "image",
    poll: null,
    published_at: _hoursAgo(8),
    likes_count: 2841,
    comments_count: 183,
    author: {
      studio_name: "Aurora Studio",
      username: "aurora_studio",
      avatar_url: "https://api.dicebear.com/7.x/initials/svg?seed=Aurora",
    },
  },

  // ── 3. Poll post ──────────────────────────────────────────────────────────
  {
    post_id: "mock-post-poll",
    body: "We're designing the final boss for Chrono Blade and can't agree internally — so we're letting you decide. Which version sounds more interesting to fight?\n\n#ChronoBlade #gamedev #indiegames",
    media_url: null,
    media_type: null,
    poll: {
      options: [
        { label: "Version A — Armored Titan (brute force)", votes: 1340 },
        { label: "Version B — Time Phantom (mirrors your moves)", votes: 2180 },
      ],
    },
    published_at: _hoursAgo(20),
    likes_count: 4102,
    comments_count: 312,
    author: {
      studio_name: "Pixel Forge",
      username: "pixel_forge",
      avatar_url: "https://api.dicebear.com/7.x/initials/svg?seed=Pixel",
    },
  },

  // ── 4. Video post ─────────────────────────────────────────────────────────
  {
    post_id: "mock-post-video",
    body: "Greenhouse — Official Announcement Trailer. Coming to Steam and Web, 2026. Wishlist now and help a tiny team of two get noticed. 🌱\n\n#Greenhouse #cozygames #indiedev",
    media_url:
      "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=1200&h=675&fit=crop&q=80",
    media_type: "video",
    poll: null,
    published_at: _hoursAgo(36),
    likes_count: 3215,
    comments_count: 241,
    author: {
      studio_name: "Ember Works",
      username: "ember_works",
      avatar_url: "https://api.dicebear.com/7.x/initials/svg?seed=Ember",
    },
  },
];

// ─── API helpers ──────────────────────────────────────────────────────────────

/**
 * Fetch the public post feed.
 *
 * Returns mock data today. Swap the body for a real fetch() call once the
 * backend /posts/feed endpoint is live.
 */
export async function fetchPostFeed(
  _limit = 20,
  _offset = 0,
): Promise<Post[]> {
  return Promise.resolve(MOCK_POSTS);
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

/**
 * Format an ISO 8601 timestamp as a human-readable relative time string.
 * e.g. "3m ago", "2h ago", "4d ago"
 */
export function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}