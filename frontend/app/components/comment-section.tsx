"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  COMMENT_BODY_MAX_LENGTH,
  createComment,
  deleteComment,
  listComments,
  NotSignedInError,
  type Comment,
  type CommentOrder,
  type CommentTarget,
} from "../../lib/commentsApi";
import { formatRelativeTime } from "../../lib/postsApi";
import { getSessionUser } from "../../lib/auth";

const PAGE_SIZE = 20;

/** undefined until localStorage has been read (avoids a signed-out flash). */
function useCurrentUserId(): string | null | undefined {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setUserId(getSessionUser()?.user_id ?? null);
  }, []);
  return userId;
}

function commentsLabel(count: number): string {
  return count === 1 ? "1 comment" : `${count.toLocaleString()} comments`;
}

// ─── Thread ───────────────────────────────────────────────────────────────────

interface CommentThreadProps {
  target: CommentTarget;
  compact?: boolean;
  /** Called with the server total after every load, add and delete. */
  onCountChange?: (count: number) => void;
}

/** Sort toggle, composer, comment list and "show more" for one clip or post. */
export function CommentThread({ target, compact = false, onCountChange }: CommentThreadProps) {
  const { kind, id } = target;
  const userId = useCurrentUserId();

  const [order, setOrder] = useState<CommentOrder>("newest");
  const [items, setItems] = useState<Comment[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);

  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const requestSeq = useRef(0);
  const onCountRef = useRef(onCountChange);
  useEffect(() => {
    onCountRef.current = onCountChange;
  });

  const inputId = useId();
  const textSize = compact ? "text-xs" : "text-sm";

  const updateTotal = useCallback((next: number) => {
    setTotal(next);
    onCountRef.current?.(next);
  }, []);

  // Only the latest request wins, so switching sort order quickly never
  // shows a stale list.
  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    setStatus("loading");
    try {
      const res = await listComments({ kind, id }, { order, limit: PAGE_SIZE });
      if (seq !== requestSeq.current) return;
      setItems(res.items);
      updateTotal(res.total);
      setStatus("ready");
    } catch {
      if (seq === requestSeq.current) setStatus("error");
    }
  }, [kind, id, order, updateTotal]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadMore() {
    const seq = requestSeq.current;
    setLoadingMore(true);
    try {
      const res = await listComments({ kind, id }, { order, limit: PAGE_SIZE, offset: items.length });
      if (seq !== requestSeq.current) return;
      // Comments added meanwhile shift offsets; skip anything already shown.
      setItems((prev) => {
        const seen = new Set(prev.map((c) => c.comment_id));
        return [...prev, ...res.items.filter((c) => !seen.has(c.comment_id))];
      });
      updateTotal(res.total);
    } catch {
      setFormError("Couldn't load more comments.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!userId || posting) return;

    const text = draft.trim();
    if (!text) {
      setFormError("Comment can't be empty.");
      return;
    }
    if (text.length > COMMENT_BODY_MAX_LENGTH) {
      setFormError(`Keep it under ${COMMENT_BODY_MAX_LENGTH} characters.`);
      return;
    }

    setPosting(true);
    setFormError(null);
    try {
      const comment = await createComment({ kind, id }, text);
      setItems((prev) => {
        if (order === "newest") return [comment, ...prev];
        // Oldest-first: it belongs at the end, which is on screen only once
        // every earlier comment has been loaded.
        return prev.length >= total ? [...prev, comment] : prev;
      });
      updateTotal(total + 1);
      setDraft("");
    } catch (err) {
      setFormError(
        err instanceof NotSignedInError
          ? "That account no longer exists. Pick another one in the header."
          : err instanceof Error
            ? err.message
            : "Couldn't post your comment. Please try again.",
      );
    } finally {
      setPosting(false);
    }
  }

  async function handleDelete(commentId: string) {
    if (!userId) return;
    if (!confirm("Delete this comment?")) return;
    setDeletingId(commentId);
    try {
      await deleteComment(commentId);
      setItems((prev) => prev.filter((c) => c.comment_id !== commentId));
      updateTotal(Math.max(0, total - 1));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't delete the comment.");
    } finally {
      setDeletingId(null);
    }
  }

  const length = draft.trim().length;

  return (
    <div className={`flex flex-col gap-3 ${textSize}`}>
      {/* Sort */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-[var(--text-primary)]">{commentsLabel(total)}</span>
        <label className="flex items-center gap-2 text-[var(--text-muted)]">
          <span className="sr-only">Sort comments</span>
          <select
            value={order}
            onChange={(e) => setOrder(e.target.value as CommentOrder)}
            className="rounded-md bg-[var(--bg-elevated)] text-[var(--text-primary)] px-2 py-1 border border-transparent focus:border-[var(--accent-primary)] outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>

      {/* Composer */}
      {userId === null && (
        <p className="m-0 text-[var(--text-muted)]">
          Log in to join the conversation.
        </p>
      )}
      {userId && (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-2">
          <label htmlFor={inputId} className="sr-only">Add a comment</label>
          <textarea
            id={inputId}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (formError) setFormError(null);
            }}
            rows={compact ? 2 : 3}
            placeholder="Add a comment…"
            aria-invalid={!!formError}
            aria-describedby={formError ? `${inputId}-error` : undefined}
            className="w-full resize-y rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)] px-3 py-2 border border-transparent focus:border-[var(--accent-primary)] outline-none"
          />
          <div className="flex items-center justify-between gap-3">
            <span
              className={length > COMMENT_BODY_MAX_LENGTH ? "text-[#f87171]" : "text-[var(--text-muted)]"}
              style={{ fontVariantNumeric: "tabular-nums", fontSize: "0.7rem" }}
            >
              {length}/{COMMENT_BODY_MAX_LENGTH}
            </span>
            <button type="submit" className="btn btn-primary btn-sm" disabled={posting || length === 0}>
              {posting ? "Posting…" : "Comment"}
            </button>
          </div>
        </form>
      )}
      {formError && (
        <p id={`${inputId}-error`} role="alert" className="m-0 text-[#f87171]">
          {formError}
        </p>
      )}

      {/* List */}
      {status === "loading" && (
        <p role="status" className="m-0 py-4 text-center text-[var(--text-muted)]">Loading comments…</p>
      )}
      {status === "error" && (
        <p role="alert" className="m-0 py-4 text-center text-[var(--text-muted)]">
          Couldn&apos;t load comments.{" "}
          <button type="button" onClick={() => void load()} className="underline text-[var(--accent-primary)]">
            Retry
          </button>
        </p>
      )}
      {status === "ready" && items.length === 0 && (
        <p className="m-0 py-4 text-center text-[var(--text-muted)]">
          No comments yet. Start the conversation.
        </p>
      )}
      {status === "ready" && items.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col gap-3">
          {items.map((comment) => (
            <li key={comment.comment_id} className="flex gap-3">
              {comment.author.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={comment.author.avatar_url}
                  alt=""
                  width={28}
                  height={28}
                  className="w-7 h-7 rounded-full object-cover flex-shrink-0 bg-[var(--bg-elevated)]"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center flex-shrink-0 text-xs text-[var(--text-muted)]"
                >
                  {comment.author.display_name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="font-medium text-[var(--text-primary)]">{comment.author.display_name}</span>
                  <span className="text-[var(--text-muted)]" style={{ fontSize: "0.7rem" }}>
                    @{comment.author.username} ·{" "}
                    <time dateTime={comment.created_at}>{formatRelativeTime(comment.created_at)}</time>
                  </span>
                  {comment.author.user_id === userId && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(comment.comment_id)}
                      disabled={deletingId === comment.comment_id}
                      className="ml-auto text-[var(--text-muted)] hover:text-[#f87171] disabled:opacity-50"
                      style={{ fontSize: "0.7rem" }}
                      aria-label="Delete your comment"
                    >
                      {deletingId === comment.comment_id ? "Deleting…" : "Delete"}
                    </button>
                  )}
                </div>
                <p className="m-0 mt-0.5 text-[var(--text-primary)] whitespace-pre-line break-words">
                  {comment.body}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {status === "ready" && items.length < total && (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="self-start text-[var(--accent-primary)] disabled:opacity-50"
        >
          {loadingMore ? "Loading…" : `Show more comments (${total - items.length})`}
        </button>
      )}
    </div>
  );
}

// ─── Collapsible section for cards ────────────────────────────────────────────

interface CommentSectionProps {
  target: CommentTarget;
  /** comments_count from the feed response */
  initialCount: number;
  compact?: boolean;
  /** Start expanded (e.g. a post opened from a notification). */
  defaultOpen?: boolean;
  onCountChange?: (count: number) => void;
}

/** "N comments" button that expands the thread inline under a card. */
export default function CommentSection({
  target,
  initialCount,
  compact = false,
  defaultOpen = false,
  onCountChange,
}: CommentSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [count, setCount] = useState(initialCount);
  const threadId = useId();

  // A feed reload brings a fresh count from the database.
  useEffect(() => {
    setCount(initialCount);
  }, [initialCount]);

  const handleCount = useCallback(
    (next: number) => {
      setCount(next);
      onCountChange?.(next);
    },
    [onCountChange],
  );

  return (
    <div className="mt-4 pt-3 border-t border-[var(--bg-elevated)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={threadId}
        className={`flex items-center gap-2 px-2 -mx-2 rounded-lg min-h-[44px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] ${compact ? "text-xs" : "text-sm"}`}
        style={{ transition: "background-color 150ms ease, color 150ms ease" }}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{commentsLabel(count)}</span>
      </button>
      <div id={threadId} hidden={!open} className="mt-2">
        {open && <CommentThread target={target} compact={compact} onCountChange={handleCount} />}
      </div>
    </div>
  );
}
