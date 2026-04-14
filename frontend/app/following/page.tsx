"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getFollowing, type FollowUser } from "../../lib/followsApi";

export default function FollowingPage() {
  const [following, setFollowing] = useState<FollowUser[]>([]);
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
    async function fetchFollowing() {
      if (!currentUserId) {
        setLoading(false);
        return;
      }

      try {
        const data = await getFollowing(currentUserId);
        setFollowing(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load following list"
        );
      } finally {
        setLoading(false);
      }
    }

    fetchFollowing();
  }, [currentUserId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-[var(--text-muted)]">Loading...</p>
      </div>
    );
  }

  if (!currentUserId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-[var(--text-muted)]">
          Please log in to view your following list
        </p>
        <Link href="/" className="btn btn-primary">
          Go Home
        </Link>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-[var(--text-muted)]">{error}</p>
        <Link href="/" className="btn btn-primary">
          Go Home
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="flex items-center gap-4 mb-8">
          <Link href="/" className="btn btn-secondary">
            Back
          </Link>
          <h1>Following</h1>
        </div>

        {following.length === 0 ? (
          <div className="card">
            <p className="text-[var(--text-muted)] text-center py-8">
              You are not following anyone yet
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {following.map((user) => (
              <Link
                key={user.user_id}
                href={`/user/${user.username}`}
                className="card block hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg">{user.username}</h3>
                    <p className="text-sm text-[var(--text-muted)]">
                      {user.email}
                    </p>
                  </div>
                  <span className="text-sm text-[var(--accent-primary)]">
                    View Profile →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
