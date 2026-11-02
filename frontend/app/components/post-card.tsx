"use client";

import type { Post } from "../../lib/postsApi";
import { formatRelativeTime } from "../../lib/postsApi";
import CommentSection from "./comment-section";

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
  /** Show the comment thread expanded (the single-post page). */
  commentsOpen?: boolean;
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

// ─── Card content (shared between standalone and grid modes) ──────────────────

function PostCardContent({
  post,
  isPhone,
  commentsOpen = false,
}: {
  post: Post;
  isPhone: boolean;
  commentsOpen?: boolean;
}) {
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

      <CommentSection
        target={{ kind: "post", id: post.post_id }}
        initialCount={post.comments_count}
        compact={isPhone}
        defaultOpen={commentsOpen}
      />
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export default function PostCard({
  post,
  viewMode = "desktop",
  standalone = true,
  commentsOpen = false,
}: PostCardProps) {
  const isPhone = viewMode === "phone";

  // Non-standalone: just the card, parent owns the snap wrapper + positioning
  if (!standalone) {
    return <PostCardContent post={post} isPhone={isPhone} commentsOpen={commentsOpen} />;
  }

  // Standalone: full-height snap-scroll wrapper (phone view or single-post stop)
  return (
    <div
      className={`relative w-full snap-start snap-always flex items-center justify-center bg-[var(--bg-primary)] overflow-hidden ${
        isPhone ? "h-[956px]" : "h-screen"
      }`}
    >
      <div className={isPhone ? "mx-3 w-full" : "mx-4 w-full max-w-[580px]"}>
        <PostCardContent post={post} isPhone={isPhone} commentsOpen={commentsOpen} />
      </div>
    </div>
  );
}
