"use client";

import { useEffect, useState } from "react";
import {
  likeClip,
  NotSignedInError,
  unlikeClip,
} from "../../lib/clipLikesApi";

interface ClipLikeButtonProps {
  clipId: string;
  likeCount: number;
  liked: boolean;
}

function useCurrentUserId(): string | null | undefined {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setUserId(localStorage.getItem("currentUserId"));
  }, []);
  return userId;
}

function likesLabel(count: number): string {
  return count === 1 ? "1 like" : `${count} likes`;
}

export default function ClipLikeButton({ clipId, likeCount, liked }: ClipLikeButtonProps) {
  const userId = useCurrentUserId();
  const [count, setCount] = useState(likeCount);
  const [isLiked, setIsLiked] = useState(liked);
  const [pending, setPending] = useState(false);
  const [prompt, setPrompt] = useState<string | null>(null);

  useEffect(() => {
    setCount(likeCount);
    setIsLiked(liked);
  }, [clipId, likeCount, liked]);

  async function toggle() {
    if (pending || userId === undefined) return;
    if (!userId) {
      setPrompt("Sign in to like this clip. Pick an account in the header.");
      return;
    }

    const previousLiked = isLiked;
    const previousCount = count;
    const nextLiked = !previousLiked;
    setIsLiked(nextLiked);
    setCount(Math.max(0, previousCount + (nextLiked ? 1 : -1)));
    setPrompt(null);
    setPending(true);

    try {
      const result = nextLiked
        ? await likeClip(clipId, userId)
        : await unlikeClip(clipId, userId);
      setIsLiked(result.liked);
      setCount(result.like_count);
    } catch (error) {
      setIsLiked(previousLiked);
      setCount(previousCount);
      setPrompt(
        error instanceof NotSignedInError
          ? "Sign in to like this clip. Pick an account in the header."
          : error instanceof Error
            ? error.message
            : "Couldn't update that like.",
      );
    } finally {
      setPending(false);
    }
  }

  const action = isLiked ? "Unlike" : "Like";

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-disabled={pending || userId === undefined}
        aria-pressed={isLiked}
        aria-label={`${action}, ${likesLabel(count)}`}
        className={`btn btn-sm flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] aria-disabled:opacity-60 ${isLiked ? "btn-primary" : "btn-secondary"}`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill={isLiked ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
        </svg>
        {count}
      </button>
      {prompt && (
        <p role="status" className="m-0 max-w-[16rem] text-right text-xs text-[var(--text-muted)]">
          {prompt}
        </p>
      )}
    </div>
  );
}
