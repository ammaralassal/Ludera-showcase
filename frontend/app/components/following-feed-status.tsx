"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** Everything the Following tab can show instead of a list of items. */
export type FollowingFeedState =
  | "loading"
  | "signed-out"
  | "error"
  | "no-follows"
  | "no-content"
  | "ready";

/**
 * Message for the Following tab when there is nothing to list. Renders
 * nothing once the feed has items ("ready").
 */
export default function FollowingFeedStatus({
  state,
  onRetry,
}: {
  state: FollowingFeedState;
  onRetry?: () => void;
}) {
  if (state === "ready") return null;

  if (state === "loading") {
    return (
      <p className="text-center text-[var(--text-muted)] py-12" role="status">
        Loading your Following feed...
      </p>
    );
  }

  if (state === "signed-out") {
    return (
      <EmptyState
        title="Sign in to see your Following feed"
        body="Follow developers and their newest clips and posts show up here."
        action={
          <Link href="/login" className="btn btn-primary">
            Sign in
          </Link>
        }
      />
    );
  }

  if (state === "error") {
    return (
      <EmptyState
        title="Couldn't load your Following feed"
        body="Check your connection and try again."
        action={
          onRetry && (
            <button type="button" className="btn btn-secondary" onClick={onRetry}>
              Try again
            </button>
          )
        }
      />
    );
  }

  if (state === "no-follows") {
    return (
      <EmptyState
        title="You're not following any developers yet"
        body="Follow the studios behind games you like, and their new clips and posts will show up here."
        action={
          <Link href="/" className="btn btn-primary">
            Discover games
          </Link>
        }
      />
    );
  }

  return (
    <EmptyState
      title="Nothing new yet"
      body="The developers you follow haven't shared any clips or posts yet."
      action={
        <Link href="/" className="btn btn-secondary">
          Discover more games
        </Link>
      }
    />
  );
}

function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-lg text-[var(--text-primary)]">{title}</p>
      <p className="max-w-sm text-sm text-[var(--text-muted)]">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
