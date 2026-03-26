"use client";

import { useState } from "react";
import type { FriendPlayingUser } from "../../lib/followsApi";

interface FriendsPlayingTagProps {
  friends: FriendPlayingUser[];
  variant?: "compact" | "full";
}

export default function FriendsPlayingTag({
  friends,
  variant = "compact",
}: FriendsPlayingTagProps) {
  const [showPopover, setShowPopover] = useState(false);

  if (!friends || friends.length === 0) {
    return null;
  }

  const count = friends.length;
  const firstFriend = friends[0];
  const othersCount = count - 1;

  const getLabel = () => {
    if (count === 1) {
      return `${firstFriend.username} is playing`;
    } else if (count === 2) {
      return `${firstFriend.username} and 1 other are playing`;
    } else {
      return `${firstFriend.username} and ${othersCount} others are playing`;
    }
  };

  const getCompactLabel = () => {
    if (count === 1) {
      return "1 friend playing";
    }
    return `${count} friends playing`;
  };

  return (
    <div className="relative inline-block">
      <button
        className="px-3 py-1 rounded-full bg-[var(--accent-secondary)]/20 text-xs text-[var(--accent-secondary)] font-medium hover:bg-[var(--accent-secondary)]/30 transition-colors flex items-center gap-1.5"
        onMouseEnter={() => setShowPopover(true)}
        onMouseLeave={() => setShowPopover(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setShowPopover(!showPopover);
        }}
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        {variant === "full" ? getLabel() : getCompactLabel()}
      </button>

      {showPopover && (
        <div
          className="absolute bottom-full left-0 mb-2 z-50 min-w-[200px] bg-[var(--bg-elevated)] rounded-lg shadow-lg border border-[var(--bg-secondary)] p-3"
          onMouseEnter={() => setShowPopover(true)}
          onMouseLeave={() => setShowPopover(false)}
        >
          <p className="text-xs font-semibold text-[var(--text-muted)] mb-2">
            {count === 1 ? "Friend playing:" : "Friends playing:"}
          </p>
          <div className="space-y-1.5">
            {friends.map((friend) => (
              <div
                key={friend.user_id}
                className="text-sm text-[var(--text-primary)]"
              >
                {friend.username}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
