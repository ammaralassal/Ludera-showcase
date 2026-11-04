"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import Link from "next/link";
import PostCard from "../../components/post-card";
import {
  createPost,
  deletePost,
  fetchPostFeed,
  POST_BODY_MAX_LENGTH,
  PostSaveError,
  type Post,
  type PostFieldErrors,
} from "../../../lib/postsApi";
import { getSessionUser } from "../../../lib/auth";


/** Mirrors backend/schemas/post.py so most mistakes never leave the browser. */
function validate(body: string, mediaUrl: string): PostFieldErrors {
  const errors: PostFieldErrors = {};
  const text = body.trim();
  if (!text) errors.body = "Post text is required";
  else if (text.length > POST_BODY_MAX_LENGTH)
    errors.body = `Keep it under ${POST_BODY_MAX_LENGTH} characters`;

  const url = mediaUrl.trim();
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
    } catch {
      errors.media_url = "Must be a valid http(s) URL";
    }
  }
  return errors;
}

export default function DeveloperPostsPage() {
  // undefined = session not read yet; null = not a developer
  const [developerId, setDeveloperId] = useState<string | null | undefined>(undefined);

  const [body, setBody] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [fieldErrors, setFieldErrors] = useState<PostFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [justPublished, setJustPublished] = useState(false);
  const [previewBroken, setPreviewBroken] = useState(false);

  const [posts, setPosts] = useState<Post[] | null>(null);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const bodyId = useId();
  const mediaId = useId();

  useEffect(() => {
    const user = getSessionUser();
    setDeveloperId(user?.roles.includes("developer") ? user.user_id : null);
  }, []);

  const loadPosts = useCallback(async () => {
    if (!developerId) return;
    setPostsError(null);
    try {
      setPosts(await fetchPostFeed(50, 0, { developerId }));
    } catch (err) {
      setPostsError(err instanceof Error ? err.message : "Failed to load posts.");
    }
  }, [developerId]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!developerId || publishing) return;

    const errors = validate(body, mediaUrl);
    setFieldErrors(errors);
    setJustPublished(false);
    if (Object.keys(errors).length > 0) {
      setFormError("Please fix the highlighted fields. Nothing was published.");
      return;
    }

    setPublishing(true);
    setFormError(null);
    try {
      const post = await createPost({
        body: body.trim(),
        media_url: mediaUrl.trim() || null,
      });
      setPosts((prev) => [post, ...(prev ?? [])]);
      setBody("");
      setMediaUrl("");
      setPreviewBroken(false);
      setJustPublished(true);
    } catch (err) {
      if (err instanceof PostSaveError) {
        setFieldErrors(err.fieldErrors);
        setFormError(`${err.message} Nothing was published.`);
      } else {
        setFormError("Couldn't reach the server. Nothing was published — please try again.");
      }
    } finally {
      setPublishing(false);
    }
  }

  async function handleDelete(postId: string) {
    if (!developerId) return;
    if (!confirm("Delete this post? This can't be undone.")) return;
    setDeletingId(postId);
    try {
      await deletePost(postId);
      setPosts((prev) => (prev ?? []).filter((p) => p.post_id !== postId));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete post.");
    } finally {
      setDeletingId(null);
    }
  }

  if (developerId === undefined) return null;

  if (developerId === null) {
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--bg-primary)", padding: "32px 16px" }}>
        <div style={{ maxWidth: "360px", textAlign: "center" }}>
          <h2 style={{ margin: "0 0 8px", color: "var(--text-primary)" }}>Access Restricted</h2>
          <p style={{ color: "var(--text-muted)", fontSize: "0.875rem", marginBottom: "24px" }}>
            You need a developer account to write posts.
          </p>
          <Link href="/dev/create" className="btn btn-primary">Create Developer Profile</Link>
        </div>
      </main>
    );
  }

  const trimmedLength = body.trim().length;
  const overLimit = trimmedLength > POST_BODY_MAX_LENGTH;
  const showPreview = mediaUrl.trim() !== "" && !fieldErrors.media_url && !previewBroken;

  return (
    <main style={{ minHeight: "100vh", backgroundColor: "var(--bg-primary)", padding: "48px 16px" }}>
      <div style={{ maxWidth: "720px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "32px" }}>

        {/* Header */}
        <header>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", fontWeight: 600, color: "var(--accent-primary)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "8px" }}>
            <span>Developer Portal</span>
            <ChevronRightIcon />
            <span>Posts</span>
          </div>
          <h1 style={{ margin: "0 0 6px", color: "var(--text-primary)" }}>Studio Posts</h1>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.875rem" }}>
            Share updates with players. Posts appear in the feed and on your games&apos; Posts tab.
          </p>
        </header>

        {/* Composer */}
        <section style={{ borderRadius: "12px", border: "1px solid var(--bg-elevated)", backgroundColor: "var(--bg-secondary)", padding: "24px" }}>
          <h2 style={{ margin: "0 0 16px", fontSize: "1rem", fontWeight: 600, color: "var(--text-primary)" }}>
            New post
          </h2>

          <form onSubmit={handleSubmit} noValidate style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <label htmlFor={bodyId} style={labelStyle}>Text</label>
              <textarea
                id={bodyId}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  setJustPublished(false);
                }}
                rows={5}
                placeholder="What's new with your game?"
                aria-invalid={!!fieldErrors.body}
                aria-describedby={`${bodyId}-hint${fieldErrors.body ? ` ${bodyId}-error` : ""}`}
                style={{ ...inputStyle, resize: "vertical", minHeight: "120px" }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", marginTop: "6px" }}>
                <FieldError id={`${bodyId}-error`} message={fieldErrors.body} />
                <span
                  id={`${bodyId}-hint`}
                  style={{ marginLeft: "auto", fontSize: "0.75rem", color: overLimit ? "#f87171" : "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}
                >
                  {trimmedLength}/{POST_BODY_MAX_LENGTH}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor={mediaId} style={labelStyle}>
                Image URL <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>(optional)</span>
              </label>
              <input
                id={mediaId}
                type="url"
                inputMode="url"
                value={mediaUrl}
                onChange={(e) => {
                  setMediaUrl(e.target.value);
                  setPreviewBroken(false);
                  setFieldErrors((prev) => ({ ...prev, media_url: undefined }));
                }}
                placeholder="https://…"
                aria-invalid={!!fieldErrors.media_url}
                aria-describedby={fieldErrors.media_url ? `${mediaId}-error` : undefined}
                style={inputStyle}
              />
              <FieldError id={`${mediaId}-error`} message={fieldErrors.media_url} />
              {showPreview && (
                <div style={{ marginTop: "12px", borderRadius: "8px", overflow: "hidden", backgroundColor: "var(--bg-elevated)" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mediaUrl.trim()}
                    alt="Image preview"
                    onError={() => setPreviewBroken(true)}
                    style={{ width: "100%", maxHeight: "280px", objectFit: "cover", display: "block" }}
                  />
                </div>
              )}
              {previewBroken && (
                <p style={{ margin: "6px 0 0", fontSize: "0.75rem", color: "#FFB400" }}>
                  This image couldn&apos;t be loaded. Check the link before publishing.
                </p>
              )}
            </div>

            {formError && (
              <div role="alert" style={{ padding: "12px 16px", borderRadius: "8px", backgroundColor: "#ef444420", border: "1px solid #ef444440", fontSize: "0.875rem", color: "#f87171" }}>
                {formError}
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <button type="submit" className="btn btn-primary" disabled={publishing}>
                {publishing ? "Publishing…" : "Publish post"}
              </button>
              <span role="status" style={{ fontSize: "0.8125rem", color: "#4ade80" }}>
                {justPublished ? "Published." : ""}
              </span>
            </div>
          </form>
        </section>

        {/* Your posts */}
        <section style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 600, color: "var(--text-primary)" }}>
            Your posts
            {posts && posts.length > 0 && (
              <span style={{ fontWeight: 400, color: "var(--text-muted)", marginLeft: "8px" }}>({posts.length})</span>
            )}
          </h2>

          {postsError && (
            <div role="alert" style={{ padding: "12px 16px", borderRadius: "8px", backgroundColor: "#ef444420", border: "1px solid #ef444440", fontSize: "0.875rem", color: "#f87171" }}>
              {postsError}{" "}
              <button onClick={() => void loadPosts()} style={{ color: "inherit", textDecoration: "underline", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                Retry
              </button>
            </div>
          )}

          {!posts && !postsError && (
            <p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: "0.875rem", padding: "48px 0" }}>Loading posts…</p>
          )}

          {posts && posts.length === 0 && (
            <p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: "0.875rem", padding: "48px 0", margin: 0 }}>
              You haven&apos;t posted yet. Your first post will show up here and in the feed.
            </p>
          )}

          {posts && posts.length > 0 && (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "12px" }}>
              {posts.map((post) => (
                <li key={post.post_id} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <PostCard post={post} isVisible standalone={false} />
                  <button
                    onClick={() => void handleDelete(post.post_id)}
                    disabled={deletingId === post.post_id}
                    style={{ alignSelf: "flex-end", fontSize: "0.8125rem", color: "#f87171", background: "none", border: "none", cursor: "pointer", padding: "4px 0", opacity: deletingId === post.post_id ? 0.5 : 1 }}
                  >
                    {deletingId === post.post_id ? "Deleting…" : "Delete"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

const labelStyle = {
  display: "block",
  marginBottom: "6px",
  fontSize: "0.875rem",
  fontWeight: 500,
  color: "var(--text-primary)",
} as const;

const inputStyle = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: "8px",
  border: "1px solid var(--bg-elevated)",
  backgroundColor: "var(--bg-primary)",
  color: "var(--text-primary)",
  fontSize: "0.9375rem",
  fontFamily: "inherit",
} as const;

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} style={{ margin: "6px 0 0", fontSize: "0.75rem", color: "#f87171" }}>
      {message}
    </p>
  );
}

function ChevronRightIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" width={16} height={16} aria-hidden>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}
