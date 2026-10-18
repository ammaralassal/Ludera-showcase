"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import PostCard from "./post-card";
import { fetchPostFeed, type Post } from "../../lib/postsApi";

const PAGE_SIZE = 10;

interface DeveloperPostsProps {
  developerId: string;
  /** Shows "Write a post" so studios can jump to the composer. */
  isOwner?: boolean;
}

/** A studio's posts, newest first, with comments — for profile Posts tabs. */
export default function DeveloperPosts({ developerId, isOwner = false }: DeveloperPostsProps) {
  const [posts, setPosts] = useState<Post[] | null>(null); // null = loading
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    setPosts(null);
    setError(null);
    try {
      const items = await fetchPostFeed(PAGE_SIZE, 0, { developerId });
      if (seq !== requestSeq.current) return;
      setPosts(items);
      setHasMore(items.length === PAGE_SIZE);
    } catch {
      if (seq === requestSeq.current) setError("Couldn't load posts.");
    }
  }, [developerId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadMore() {
    if (!posts) return;
    const seq = requestSeq.current;
    setLoadingMore(true);
    try {
      const items = await fetchPostFeed(PAGE_SIZE, posts.length, { developerId });
      if (seq !== requestSeq.current) return;
      setPosts((prev) => {
        const seen = new Set((prev ?? []).map((p) => p.post_id));
        return [...(prev ?? []), ...items.filter((p) => !seen.has(p.post_id))];
      });
      setHasMore(items.length === PAGE_SIZE);
    } catch {
      setError("Couldn't load more posts.");
    } finally {
      setLoadingMore(false);
    }
  }

  const writeButton = isOwner && (
    <Link href="/developer/posts" className="btn btn-primary btn-sm">
      Write a post
    </Link>
  );

  if (error && !posts) {
    return (
      <div role="alert" className="py-12 text-center text-sm text-[var(--text-muted)]">
        {error}{" "}
        <button type="button" onClick={() => void load()} className="underline text-[var(--accent-primary)]">
          Retry
        </button>
      </div>
    );
  }

  if (!posts) {
    return (
      <p role="status" className="py-12 text-center text-sm text-[var(--text-muted)]">
        Loading posts…
      </p>
    );
  }

  if (posts.length === 0) {
    return (
      <div className="py-12 flex flex-col items-center gap-4 text-sm text-[var(--text-muted)]">
        <p className="m-0">No posts yet.</p>
        {writeButton}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 max-w-[680px]">
      {writeButton && <div className="flex justify-end">{writeButton}</div>}
      {posts.map((post) => (
        <PostCard key={post.post_id} post={post} isVisible standalone={false} />
      ))}
      {error && (
        <p role="alert" className="m-0 text-sm text-red-400">
          {error}
        </p>
      )}
      {hasMore && (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="btn btn-secondary btn-sm self-center"
        >
          {loadingMore ? "Loading…" : "Show more posts"}
        </button>
      )}
    </div>
  );
}
