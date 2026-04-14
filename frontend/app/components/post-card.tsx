"use client";

import { useState } from "react";
import type { Post, PollOption } from "../../lib/postsApi";
import { formatRelativeTime } from "../../lib/postsApi";

type ViewMode = "desktop" | "phone";

interface PostCardProps {
  post: Post;
  /** True when this card is snapped into view. Matches VideoCard's prop API. */
  isVisible: boolean;
  viewMode?: ViewMode;
  /**
   * When true (default) the component renders its own full-height snap-scroll
   * outer wrapper — used for phone view or single-post desktop stops.
   *
   * When false the component renders only the inner card content, letting the
   * parent control layout and snap behaviour — used for the 2-per-stop desktop
   * grid.
   */
  standalone?: boolean;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MediaImage({ url, isPhone }: { url: string; isPhone: boolean }) {
  return (
    <div
      className={`mt-4 rounded-xl overflow-hidden ${
        isPhone ? "max-h-28" : "aspect-video"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="w-full h-full object-cover" />
    </div>
  );
}

function MediaVideo({ url, isPhone }: { url: string; isPhone: boolean }) {
  return (
    <div
      className={`mt-4 rounded-xl overflow-hidden relative cursor-pointer group ${
        isPhone ? "max-h-28" : "aspect-video"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
      />
      {/* Dark overlay */}
      <div className="absolute inset-0 bg-black/40 group-hover:bg-black/30 transition-colors duration-200" />
      {/* Play button */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
        <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center border border-white/30">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="white"
            aria-hidden="true"
          >
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
        </div>
        {!isPhone && (
          <span className="text-white/60 text-xs">Video player coming soon</span>
        )}
      </div>
    </div>
  );
}

function PollBlock({
  options,
  isPhone,
}: {
  options: PollOption[];
  isPhone: boolean;
}) {
  const [votedIndex, setVotedIndex] = useState<number | null>(null);

  const totalVotes = options.reduce((sum, o) => sum + o.votes, 0);

  function getPct(votes: number): number {
    if (totalVotes === 0) return 0;
    return Math.round((votes / totalVotes) * 100);
  }

  return (
    <div className={`mt-4 space-y-2 ${isPhone ? "text-xs" : "text-sm"}`}>
      {options.map((option, i) => {
        const pct = getPct(option.votes);
        const isWinner =
          votedIndex !== null &&
          option.votes === Math.max(...options.map((o) => o.votes));

        return (
          <button
            key={option.label}
            onClick={() => {
              if (votedIndex === null) setVotedIndex(i);
            }}
            disabled={votedIndex !== null}
            className={`w-full text-left rounded-lg border transition-colors duration-150 overflow-hidden relative ${
              votedIndex === null
                ? "border-[var(--bg-elevated)] hover:border-[var(--accent-primary)] bg-[var(--bg-elevated)]"
                : isWinner
                ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)]"
                : "border-[var(--bg-elevated)] bg-[var(--bg-elevated)]"
            }`}
            style={{ minHeight: "44px" }}
            aria-label={`Vote for: ${option.label}`}
          >
            {/* Progress fill — shown after voting */}
            {votedIndex !== null && (
              <div
                className="absolute inset-y-0 left-0 bg-[var(--accent-primary)]/15 transition-all duration-500 ease-out"
                style={{ width: `${pct}%` }}
                aria-hidden="true"
              />
            )}
            <div className="relative flex items-center justify-between px-3 py-2.5 gap-3">
              <span
                className={`truncate ${
                  votedIndex !== null && i === votedIndex
                    ? "text-[var(--accent-primary)] font-medium"
                    : "text-[var(--text-primary)]"
                }`}
              >
                {option.label}
              </span>
              {votedIndex !== null && (
                <span
                  className="flex-shrink-0 text-[var(--text-muted)]"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {pct}%
                </span>
              )}
            </div>
          </button>
        );
      })}

      <p className="text-[var(--text-muted)] pt-1" style={{ fontSize: "0.7rem" }}>
        {votedIndex === null
          ? "Vote to see results"
          : `${totalVotes.toLocaleString()} votes`}
      </p>
    </div>
  );
}

// ─── Card content (shared between standalone and grid modes) ──────────────────

function PostCardContent({
  post,
  isPhone,
}: {
  post: Post;
  isPhone: boolean;
}) {
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(post.likes_count);

  function handleLike() {
    setLiked((prev) => !prev);
    setCount((prev) => (liked ? prev - 1 : prev + 1));
  }

  return (
    <div
      className={`card w-full ${isPhone ? "!p-4" : ""}`}
      style={{ isolation: "isolate" }}
    >
      {/* Author row */}
      <div className="flex items-center gap-3">
        {post.author.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={post.author.avatar_url}
            alt={post.author.studio_name}
            width={40}
            height={40}
            className="w-10 h-10 rounded-full object-cover flex-shrink-0 bg-[var(--bg-elevated)]"
          />
        ) : (
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center flex-shrink-0 text-sm font-medium text-[var(--text-muted)]"
          >
            {post.author.studio_name.charAt(0)}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm text-[var(--text-primary)] truncate">
            {post.author.studio_name}
          </p>
          <p className="text-xs text-[var(--text-muted)] truncate">
            @{post.author.username}
          </p>
        </div>

        <time
          className="text-xs text-[var(--text-muted)] flex-shrink-0"
          dateTime={post.published_at}
        >
          {formatRelativeTime(post.published_at)}
        </time>
      </div>

      {/* Body */}
      <p
        className={`mt-4 leading-relaxed text-[var(--text-primary)] whitespace-pre-line ${
          isPhone ? "text-xs line-clamp-5" : "text-sm line-clamp-7"
        }`}
      >
        {post.body}
      </p>

      {/* Media — image */}
      {post.media_type === "image" && post.media_url && (
        <MediaImage url={post.media_url} isPhone={isPhone} />
      )}

      {/* Media — video (thumbnail + play overlay) */}
      {post.media_type === "video" && post.media_url && (
        <MediaVideo url={post.media_url} isPhone={isPhone} />
      )}

      {/* Poll */}
      {post.poll && <PollBlock options={post.poll.options} isPhone={isPhone} />}

      {/* Engagement row */}
      <div className="mt-5 pt-4 flex items-center gap-1 border-t border-[var(--bg-elevated)]">
        {/* Like */}
        <button
          onClick={handleLike}
          className="flex items-center gap-2 px-3 rounded-lg min-h-[44px] hover:bg-[var(--bg-elevated)]"
          style={{ transition: "background-color 150ms ease" }}
          aria-label={liked ? "Unlike" : "Like"}
          aria-pressed={liked}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill={liked ? "var(--accent-primary)" : "none"}
            stroke={liked ? "var(--accent-primary)" : "var(--text-muted)"}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
          <span
            className="text-sm text-[var(--text-muted)]"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {count.toLocaleString()}
          </span>
        </button>

        {/* Comments */}
        <button
          disabled
          className="flex items-center gap-2 px-3 rounded-lg min-h-[44px] opacity-60 cursor-default"
          aria-label="Comments"
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--text-muted)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <span
            className="text-sm text-[var(--text-muted)]"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {post.comments_count.toLocaleString()}
          </span>
        </button>
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export default function PostCard({
  post,
  viewMode = "desktop",
  standalone = true,
}: PostCardProps) {
  const isPhone = viewMode === "phone";

  // Non-standalone: just the card, parent owns the snap wrapper + positioning
  if (!standalone) {
    return <PostCardContent post={post} isPhone={isPhone} />;
  }

  // Standalone: full-height snap-scroll wrapper (phone view or single-post stop)
  return (
    <div
      className={`relative w-full snap-start snap-always flex items-center justify-center bg-[var(--bg-primary)] overflow-hidden ${
        isPhone ? "h-[956px]" : "h-screen"
      }`}
    >
      <div className={isPhone ? "mx-3 w-full" : "mx-4 w-full max-w-[580px]"}>
        <PostCardContent post={post} isPhone={isPhone} />
      </div>
    </div>
  );
}