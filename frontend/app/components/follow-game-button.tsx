"use client";

import { useEffect, useState } from "react";

import { followGame, getGameFollowStatus, unfollowGame } from "../../lib/followsApi";

interface FollowGameButtonProps {
  gameId: string;
  currentUserId: string | null;
}

/** Follow / unfollow a game. Game follows feed the discovery ranker. */
export default function FollowGameButton({ gameId, currentUserId }: FollowGameButtonProps) {
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!currentUserId) return;
    getGameFollowStatus(gameId, currentUserId)
      .then(setIsFollowing)
      .catch((error) => console.error("Failed to load game follow status:", error))
      .finally(() => setLoading(false));
  }, [gameId, currentUserId]);

  const toggle = async () => {
    if (!currentUserId || actionLoading) return;
    const previous = isFollowing;
    setIsFollowing(!previous);
    setActionLoading(true);
    try {
      if (previous) {
        await unfollowGame(gameId, currentUserId);
      } else {
        await followGame(gameId, currentUserId);
      }
    } catch (error) {
      setIsFollowing(previous);
      console.error("Failed to toggle game follow:", error);
    } finally {
      setActionLoading(false);
    }
  };

  if (!currentUserId) return null;

  return (
    <button
      onClick={toggle}
      disabled={loading || actionLoading}
      className={`btn btn-sm ${isFollowing ? "btn-secondary" : "btn-primary"}`}
    >
      {loading ? "…" : isFollowing ? "Following game" : "Follow game"}
    </button>
  );
}
