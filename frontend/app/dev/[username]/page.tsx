"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { listGames, type Game } from "../../../lib/gamesApi";
import {
  getFollowersCount,
  type FollowersCount,
} from "../../../lib/followsApi";
import FollowButton from "../../components/follow-button";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface Profile {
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

export default function ProfilePage() {
  const params = useParams();
  const username = params.username as string;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [followersCount, setFollowersCount] = useState<FollowersCount | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // TODO: Replace with actual authentication
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    // In production, this would come from auth context
    const userId = localStorage.getItem("currentUserId");
    setCurrentUserId(userId);
  }, []);

  useEffect(() => {
    async function fetchProfile() {
      try {
        const res = await fetch(`${API_URL}/profiles/${username}`);
        if (!res.ok) {
          throw new Error("Profile not found");
        }
        const data = await res.json();
        setProfile(data);
        if (data.user_id) {
          const gamesList = await listGames(data.user_id);
          setGames(gamesList);

          // Fetch follower counts
          const counts = await getFollowersCount(data.user_id);
          setFollowersCount(counts);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load profile");
      } finally {
        setLoading(false);
      }
    }

    fetchProfile();
  }, [username]);

  const handleFollowChange = async (isFollowing: boolean) => {
    // Update follower count optimistically
    if (followersCount) {
      setFollowersCount({
        ...followersCount,
        followers_count:
          followersCount.followers_count + (isFollowing ? 1 : -1),
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-[var(--text-muted)]">Loading...</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-[var(--text-muted)]">
          {error || "Profile not found"}
        </p>
        <Link href="/feed" className="btn btn-primary">
          Back to Feed
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Link
        href="/"
        className="fixed top-6 left-6 z-50 btn btn-secondary btn-sm flex items-center gap-2 !rounded-full"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
        Back to Home
      </Link>
      {/* Banner */}
      <div
        className="h-48 bg-cover bg-center"
        style={{
          backgroundColor: "var(--bg-secondary)",
          backgroundImage: profile.banner_url
            ? `url(${profile.banner_url})`
            : undefined,
        }}
      />

      {/* Profile Info */}
      <div className="max-w-3xl mx-auto px-6 -mt-16">
        {/* Avatar */}
        <div
          className="w-32 h-32 rounded-full border-4 border-[var(--bg-primary)] bg-cover bg-center"
          style={{
            backgroundColor: "var(--bg-elevated)",
            backgroundImage: profile.avatar_url
              ? `url(${profile.avatar_url})`
              : undefined,
          }}
        />

        <div className="mt-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <h1>{profile.studio_name}</h1>

              {/* Follower stats */}
              {followersCount && currentUserId === profile.user_id && (
                <div className="flex gap-4 mt-2 text-sm">
                  <Link
                    href="/followers"
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <strong className="text-[var(--text-primary)]">
                      {followersCount.followers_count}
                    </strong>{" "}
                    {followersCount.followers_count === 1
                      ? "Follower"
                      : "Followers"}
                  </Link>
                  <Link
                    href="/following"
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <strong className="text-[var(--text-primary)]">
                      {followersCount.following_count}
                    </strong>{" "}
                    Following
                  </Link>
                </div>
              )}
              {followersCount && currentUserId !== profile.user_id && (
                <div className="flex gap-4 mt-2 text-sm text-[var(--text-muted)]">
                  <span>
                    <strong className="text-[var(--text-primary)]">
                      {followersCount.followers_count}
                    </strong>{" "}
                    {followersCount.followers_count === 1
                      ? "Follower"
                      : "Followers"}
                  </span>
                  <span>
                    <strong className="text-[var(--text-primary)]">
                      {followersCount.following_count}
                    </strong>{" "}
                    Following
                  </span>
                </div>
              )}
            </div>

            {/* Follow Button */}
            <FollowButton
              userId={profile.user_id}
              currentUserId={currentUserId}
              onFollowChange={handleFollowChange}
            />
          </div>

          {profile.bio && (
            <p className="mt-4 text-[var(--text-muted)] max-w-xl">
              {profile.bio}
            </p>
          )}

          {/* Social Links */}
          <div className="flex gap-4 mt-6">
            {profile.steam_url && (
              <a
                href={profile.steam_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary text-sm"
              >
                Steam
              </a>
            )}
            {profile.itch_url && (
              <a
                href={profile.itch_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary text-sm"
              >
                Itch.io
              </a>
            )}
            {profile.twitter_url && (
              <a
                href={profile.twitter_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary text-sm"
              >
                Twitter
              </a>
            )}
          </div>
        </div>

        {/* Games Section */}
        <div className="mt-12">
          <h2 className="mb-6">Games</h2>
          {games.length === 0 ? (
            <div className="card">
              <p className="text-[var(--text-muted)] text-center py-8">
                No games uploaded yet
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {games.map((game) => (
                <Link
                  key={game.game_id}
                  href={`/game/${game.game_id}`}
                  className="card block hover:bg-[var(--bg-elevated)] transition-colors"
                >
                  <h3>{game.title}</h3>
                  <p className="text-sm text-[var(--text-muted)] mt-1">
                    {game.platform} &middot; {game.status}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
