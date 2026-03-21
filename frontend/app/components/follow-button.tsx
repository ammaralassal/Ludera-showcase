"use client";

import { useState, useEffect } from "react";
import {
  followUser,
  unfollowUser,
  getFollowStatus,
} from "../../lib/followsApi";

interface FollowButtonProps {
  userId: string;
  currentUserId: string | null;
  onFollowChange?: (isFollowing: boolean) => void;
}

export default function FollowButton({
  userId,
  currentUserId,
  onFollowChange,
}: FollowButtonProps) {
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Don't show button if not authenticated or if viewing own profile
  if (!currentUserId || currentUserId === userId) {
    return null;
  }

  useEffect(() => {
    async function checkFollowStatus() {
      if (!currentUserId) return;

      try {
        const status = await getFollowStatus(userId, currentUserId);
        setIsFollowing(status.is_following);
      } catch (error) {
        console.error("Failed to check follow status:", error);
      } finally {
        setLoading(false);
      }
    }

    checkFollowStatus();
  }, [userId, currentUserId]);

  const handleFollowToggle = async () => {
    if (!currentUserId || actionLoading) return;

    // Optimistic update
    const previousState = isFollowing;
    setIsFollowing(!isFollowing);
    setActionLoading(true);

    try {
      if (isFollowing) {
        await unfollowUser(userId, currentUserId);
        onFollowChange?.(false);
      } else {
        await followUser(userId, currentUserId);
        onFollowChange?.(true);
      }
    } catch (error) {
      // Revert on error
      setIsFollowing(previousState);
      console.error("Failed to toggle follow:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Failed to update follow status"
      );
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <button className="btn btn-secondary" disabled>
        Loading...
      </button>
    );
  }

  return (
    <button
      onClick={handleFollowToggle}
      disabled={actionLoading}
      className={isFollowing ? "btn btn-secondary" : "btn btn-primary"}
    >
      {actionLoading ? "..." : isFollowing ? "Following" : "Follow"}
    </button>
  );
}
