import { getUser, getDeveloperProfile } from "../../../lib/usersApi";
import type { UserProfile, DeveloperProfile } from "../../../lib/usersApi";
import { getFollowersCount } from "../../../lib/followsApi";
import type { FollowersCount } from "../../../lib/followsApi";
import { listGames } from "../../../lib/gamesApi";
import type { Game } from "../../../lib/gamesApi";
import { getPublicProfile } from "../../../lib/userProfilesApi";
import type { PublicProfile } from "../../../lib/userProfilesApi";

export interface ProfilePageData {
  user: UserProfile;
  profile: PublicProfile;
  devProfile: DeveloperProfile | null;
  followCounts: FollowersCount;
  games: Game[];
}

/**
 * Everything /user/[username] needs, fetched in two parallel waves.
 * Runs on the server (initial render) and on the client (fallback).
 */
export async function loadProfilePageData(
  username: string
): Promise<ProfilePageData | "not_found"> {
  const [profile, devProfile] = await Promise.all([
    getPublicProfile(username),
    getDeveloperProfile(username),
  ]);
  if (!profile) return "not_found";

  const [user, followCounts, games] = await Promise.all([
    getUser(username),
    getFollowersCount(profile.user_id),
    devProfile ? listGames(profile.user_id) : Promise.resolve([]),
  ]);

  return { user, profile, devProfile, followCounts, games };
}
