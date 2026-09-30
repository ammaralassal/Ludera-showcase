const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface FollowUser {
  user_id: string;
  username: string;
  email: string;
  created_at: string;
}

export interface FollowersCount {
  followers_count: number;
  following_count: number;
}

export interface FollowStatus {
  is_following: boolean;
}

export interface FriendPlayingUser {
  user_id: string;
  username: string;
  email: string;
}

export interface FriendsPlayingData {
  friends_playing: FriendPlayingUser[];
  count: number;
}

/**
 * Follow a user
 * @param userId - The user to follow
 * @param currentUserId - The current user (in production, this comes from auth token)
 */
export async function followUser(
  userId: string,
  currentUserId: string
): Promise<void> {
  const url = new URL(`${API_BASE}/follows/users/${userId}`);
  url.searchParams.set("current_user_id", currentUserId);

  const res = await fetch(url.toString(), {
    method: "POST",
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to follow user (${res.status})`);
  }
}

/**
 * Unfollow a user
 * @param userId - The user to unfollow
 * @param currentUserId - The current user (in production, this comes from auth token)
 */
export async function unfollowUser(
  userId: string,
  currentUserId: string
): Promise<void> {
  const url = new URL(`${API_BASE}/follows/users/${userId}`);
  url.searchParams.set("current_user_id", currentUserId);

  const res = await fetch(url.toString(), {
    method: "DELETE",
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to unfollow user (${res.status})`);
  }
}

/**
 * Get list of users the current user follows
 * @param currentUserId - The current user
 */
export async function getFollowing(
  currentUserId: string
): Promise<FollowUser[]> {
  const url = new URL(`${API_BASE}/follows/users/following`);
  url.searchParams.set("current_user_id", currentUserId);

  const res = await fetch(url.toString());

  if (!res.ok) {
    throw new Error(`Failed to get following list (${res.status})`);
  }

  return res.json() as Promise<FollowUser[]>;
}

/**
 * Get list of users who follow the current user
 * @param currentUserId - The current user
 */
export async function getFollowers(
  currentUserId: string
): Promise<FollowUser[]> {
  const url = new URL(`${API_BASE}/follows/users/followers`);
  url.searchParams.set("current_user_id", currentUserId);

  const res = await fetch(url.toString());

  if (!res.ok) {
    throw new Error(`Failed to get followers list (${res.status})`);
  }

  return res.json() as Promise<FollowUser[]>;
}

/**
 * Check if current user follows a specific user
 * @param userId - The user to check
 * @param currentUserId - The current user
 */
export async function getFollowStatus(
  userId: string,
  currentUserId: string
): Promise<FollowStatus> {
  const url = new URL(`${API_BASE}/follows/users/${userId}/status`);
  url.searchParams.set("current_user_id", currentUserId);

  const res = await fetch(url.toString());

  if (!res.ok) {
    throw new Error(`Failed to get follow status (${res.status})`);
  }

  return res.json() as Promise<FollowStatus>;
}

/**
 * Get follower and following counts for a user
 * @param userId - The user to get counts for
 */
export async function getFollowersCount(
  userId: string
): Promise<FollowersCount> {
  const res = await fetch(`${API_BASE}/follows/users/${userId}/count`);

  if (!res.ok) {
    throw new Error(`Failed to get followers count (${res.status})`);
  }

  return res.json() as Promise<FollowersCount>;
}

/**
 * Get friends playing a specific game
 * @param gameId - The game to check
 * @param currentUserId - The current user
 */
export async function getFriendsPlayingGame(
  gameId: string,
  currentUserId: string
): Promise<FriendsPlayingData> {
  const url = new URL(`${API_BASE}/follows/games/${gameId}/friends-playing`);
  url.searchParams.set("current_user_id", currentUserId);

  const res = await fetch(url.toString());

  if (!res.ok) {
    throw new Error(`Failed to get friends playing game (${res.status})`);
  }

  return res.json() as Promise<FriendsPlayingData>;
}

/**
 * Get friends playing data for multiple games at once
 * @param gameIds - Array of game IDs
 * @param currentUserId - The current user
 */
export async function getFriendsPlayingBatch(
  gameIds: string[],
  currentUserId: string
): Promise<Record<string, FriendsPlayingData>> {
  if (gameIds.length === 0) {
    return {};
  }

  const url = new URL(`${API_BASE}/follows/games/friends-playing/batch`);
  gameIds.forEach((id) => url.searchParams.append("game_ids", id));
  url.searchParams.set("current_user_id", currentUserId);

  const res = await fetch(url.toString());

  if (!res.ok) {
    throw new Error(`Failed to get friends playing batch (${res.status})`);
  }

  return res.json() as Promise<Record<string, FriendsPlayingData>>;
}


/**
 * Follow a game. Feeds the discovery ranker (CAP-45).
 * @param gameId - The game to follow
 * @param currentUserId - The current user (in production, this comes from auth token)
 */
export async function followGame(gameId: string, currentUserId: string): Promise<void> {
  const url = new URL(`${API_BASE}/follows/games/${gameId}`);
  url.searchParams.set("current_user_id", currentUserId);
  const res = await fetch(url.toString(), { method: "POST" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to follow game (${res.status})`);
  }
}

/** Unfollow a game. Idempotent. */
export async function unfollowGame(gameId: string, currentUserId: string): Promise<void> {
  const url = new URL(`${API_BASE}/follows/games/${gameId}`);
  url.searchParams.set("current_user_id", currentUserId);
  const res = await fetch(url.toString(), { method: "DELETE" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail ?? `Failed to unfollow game (${res.status})`);
  }
}

/** Whether the current user follows a game. */
export async function getGameFollowStatus(
  gameId: string,
  currentUserId: string
): Promise<boolean> {
  const url = new URL(`${API_BASE}/follows/games/${gameId}/status`);
  url.searchParams.set("current_user_id", currentUserId);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Failed to load follow status (${res.status})`);
  const body = (await res.json()) as { is_following: boolean };
  return body.is_following;
}
