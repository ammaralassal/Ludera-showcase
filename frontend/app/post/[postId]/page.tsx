"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import PostCard from "../../components/post-card";
import { getPost, type Post } from "../../../lib/postsApi";

/** One studio post with its comments open. Comment notifications link here. */
export default function PostPage() {
  const params = useParams();
  const postId = params?.postId as string;

  const [post, setPost] = useState<Post | null | undefined>(undefined); // undefined = loading
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!postId) return;
    let cancelled = false;
    setPost(undefined);
    setError(false);
    getPost(postId)
      .then((p) => {
        if (!cancelled) setPost(p);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [postId]);

  return (
    <main className="mx-auto w-full max-w-[620px] px-4 py-10">
      {post === undefined && !error && (
        <p role="status" className="py-16 text-center text-[var(--text-muted)]">Loading post…</p>
      )}
      {(error || post === null) && (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="m-0 text-[var(--text-muted)]">
            {error ? "Couldn't load this post. Please try again later." : "This post was deleted."}
          </p>
          <Link href="/feed" className="btn btn-primary btn-sm">
            Back to Feed
          </Link>
        </div>
      )}
      {post && (
        <>
          <Link
            href={`/user/${post.author.username}`}
            className="mb-4 inline-block text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            ← {post.author.studio_name}
          </Link>
          <PostCard post={post} isVisible standalone={false} commentsOpen />
        </>
      )}
    </main>
  );
}
