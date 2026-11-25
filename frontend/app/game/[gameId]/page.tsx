"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { getGame, type Game } from "../../../lib/gamesApi";
import {
  classifyDemo,
  demoActionLabel,
  demoSandbox,
  type DemoSource,
} from "../../../lib/demoSource";
import { fetchFeed, type FeedClip } from "../../../lib/videosApi";
import type { CommentTarget } from "../../../lib/commentsApi";
import {
  getDeveloperProfile,
  type DeveloperProfile,
} from "../../../lib/usersApi";
import {
  getFriendsPlayingGame,
  getFollowersCount,
  type FriendsPlayingData,
  type FollowersCount,
} from "../../../lib/followsApi";
import {
  fetchPostFeed,
  formatRelativeTime,
  type Post,
} from "../../../lib/postsApi";
import FollowButton from "../../components/follow-button";
import FollowGameButton from "../../components/follow-game-button";
import SaveGameButton from "../../components/save-game-button";
import FundingCard from "../../components/funding-card";
import FriendsPlayingTag from "../../components/friends-playing-tag";
import CommentSection, { CommentThread } from "../../components/comment-section";
import WatchedVideo from "../../components/watched-video";
import { useSession } from "../../../lib/useSession";

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────

const HEADER_H = 57;
const TAB_BAR_H = 46;
const CONTENT_PAD = 28;

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function statusLabel(s: string): string {
  switch (s) {
    case "early_access":
      return "Early Access";
    case "released":
      return "Released";
    case "in_development":
      return "In Development";
    default:
      return s;
  }
}

function statusColor(s: string): string {
  if (s === "released") return "#4CAF50";
  if (s === "early_access") return "#FFB400";
  return "#008AFF";
}

function coverGradient(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h1 = Math.abs(hash) % 360;
  const h2 = (h1 + 40) % 360;
  return `linear-gradient(135deg, hsl(${h1}, 60%, 25%) 0%, hsl(${h2}, 50%, 15%) 100%)`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDuration(sec: number | null): string {
  if (sec == null) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// ─────────────────────────────────────────────────────────
// Lightbox
// ─────────────────────────────────────────────────────────

type LightboxState = {
  url: string;
  type: "image" | "video";
  /** Clip detail view: loop the clip next to its comment thread. */
  comments?: { target: CommentTarget; onCountChange: (count: number) => void };
} | null;

function Lightbox({
  media,
  onClose,
}: {
  media: LightboxState;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!media) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", handleKey);
    };
  }, [media, onClose]);

  if (!media) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Media preview"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        backgroundColor: "rgba(0,0,0,0.88)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <button
        onClick={onClose}
        aria-label="Close preview"
        style={{
          position: "absolute",
          top: "16px",
          right: "20px",
          background: "none",
          border: "none",
          color: "rgba(255,255,255,0.75)",
          fontSize: "1.4rem",
          cursor: "pointer",
          padding: "8px",
          minWidth: "44px",
          minHeight: "44px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "50%",
        }}
      >
        ✕
      </button>
      {media.comments ? (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "16px",
            width: "min(1200px, 92vw)",
            maxHeight: "92vh",
            overflowY: "auto",
          }}
        >
          <WatchedVideo
            clipId={media.comments.target.kind === "clip" ? media.comments.target.id : undefined}
            src={media.url}
            controls
            autoPlay
            loop
            playsInline
            style={{
              flex: "1 1 520px",
              minWidth: 0,
              maxHeight: "86vh",
              backgroundColor: "#000",
              borderRadius: "6px",
            }}
          />
          <aside
            aria-label="Comments"
            style={{
              flex: "1 1 320px",
              maxWidth: "100%",
              maxHeight: "86vh",
              overflowY: "auto",
              backgroundColor: "var(--bg-secondary)",
              borderRadius: "10px",
              padding: "16px",
            }}
          >
            <CommentThread
              target={media.comments.target}
              onCountChange={media.comments.onCountChange}
            />
          </aside>
        </div>
      ) : (
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "relative",
          maxWidth: "92vw",
          maxHeight: "92vh",
        }}
      >
        {media.type === "video" ? (
          <video
            src={media.url}
            controls
            autoPlay
            style={{
              display: "block",
              maxWidth: "92vw",
              maxHeight: "92vh",
              borderRadius: "6px",
            }}
          />
        ) : (
          <img
            src={media.url}
            alt="Full-size preview"
            style={{
              display: "block",
              maxWidth: "92vw",
              maxHeight: "92vh",
              objectFit: "contain",
              borderRadius: "6px",
            }}
          />
        )}
      </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Tag chip
// ─────────────────────────────────────────────────────────

function Tag({
  children,
  bg = "var(--bg-elevated)",
  color = "var(--text-primary)",
  border,
}: {
  children: React.ReactNode;
  bg?: string;
  color?: string;
  border?: string;
}) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "3px 10px",
        borderRadius: "6px",
        fontSize: "0.75rem",
        fontWeight: 500,
        backgroundColor: bg,
        color,
        border: border ?? "none",
        lineHeight: 1.5,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

// ─────────────────────────────────────────────────────────
// PostCard (works against postsApi.Post shape)
// ─────────────────────────────────────────────────────────

function PostCard({
  post,
  onMediaClick,
}: {
  post: Post;
  onMediaClick: (url: string, type: "image" | "video") => void;
}) {
  const handle = `@${post.author.username}`;

  return (
    <article
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderRadius: "14px",
        padding: "22px 24px",
        border: "1px solid var(--bg-elevated)",
      }}
    >
      <div
        style={{
          display: "flex",
          gap: "12px",
          alignItems: "center",
          paddingBottom: "12px",
          marginBottom: "12px",
          borderBottom: "1px solid var(--bg-elevated)",
        }}
      >
        {post.author.avatar_url ? (
          <img
            src={post.author.avatar_url}
            alt={post.author.studio_name}
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              objectFit: "cover",
              flexShrink: 0,
              backgroundColor: "var(--bg-elevated)",
            }}
          />
        ) : (
          <div
            aria-hidden="true"
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              backgroundColor: "var(--bg-elevated)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "0.875rem",
              color: "var(--text-muted)",
              flexShrink: 0,
            }}
          >
            {post.author.studio_name.charAt(0)}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <Link
            href={`/user/${post.author.username}`}
            style={{
              fontWeight: 600,
              fontSize: "0.875rem",
              color: "var(--text-primary)",
              textDecoration: "none",
            }}
          >
            {post.author.studio_name}
          </Link>{" "}
          <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
            {handle} · {formatRelativeTime(post.published_at)}
          </span>
        </div>
      </div>

      <p
        style={{
          margin: "0 0 10px",
          fontSize: "0.9375rem",
          lineHeight: 1.6,
          color: "var(--text-primary)",
          whiteSpace: "pre-line",
        }}
      >
        {post.body}
      </p>

      {post.media_type === "image" && post.media_url && (
        <button
          type="button"
          onClick={() => onMediaClick(post.media_url!, "image")}
          title="Click to view full image"
          aria-label="View full image"
          style={{
            display: "block",
            width: "100%",
            padding: 0,
            border: "none",
            borderRadius: "8px",
            overflow: "hidden",
            backgroundColor: "var(--bg-elevated)",
            cursor: "pointer",
          }}
        >
          <img
            src={post.media_url}
            alt=""
            style={{
              width: "100%",
              display: "block",
              maxHeight: "420px",
              objectFit: "cover",
            }}
          />
        </button>
      )}

      <CommentSection
        target={{ kind: "post", id: post.post_id }}
        initialCount={post.comments_count}
      />
    </article>
  );
}

// ─────────────────────────────────────────────────────────
// Tabs
// ─────────────────────────────────────────────────────────

function ClipsTab({
  clips,
  onOpenClip,
}: {
  clips: FeedClip[];
  /** Opens the clip detail view (looping clip + comment thread). */
  onOpenClip: (clip: FeedClip) => void;
}) {
  if (clips.length === 0) {
    return (
      <div
        style={{
          padding: "48px 0",
          textAlign: "center",
          color: "var(--text-muted)",
          fontSize: "0.9rem",
        }}
      >
        No clips yet.
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {clips.map((clip) => (
        <article
          key={clip.clip_id}
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderRadius: "14px",
            border: "1px solid var(--bg-elevated)",
            overflow: "hidden",
          }}
        >
          <div
            role="button"
            tabIndex={0}
            aria-label={`Play ${clip.title} and view comments`}
            onClick={() => onOpenClip(clip)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenClip(clip);
              }
            }}
            style={{
              position: "relative",
              backgroundColor: "#000",
              cursor: "pointer",
            }}
          >
            <video
              src={clip.playback_url}
              muted
              preload="metadata"
              style={{
                width: "100%",
                maxHeight: "440px",
                display: "block",
                objectFit: "contain",
              }}
            />
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "rgba(0,0,0,0.18)",
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "50%",
                  backgroundColor: "rgba(255,255,255,0.18)",
                  backdropFilter: "blur(4px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.4rem",
                  color: "#fff",
                }}
              >
                ▶
              </div>
            </div>
          </div>
          <div
            style={{
              padding: "14px 18px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.95rem",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {clip.title}
              </p>
              <p
                style={{
                  margin: "2px 0 0",
                  fontSize: "0.75rem",
                  color: "var(--text-muted)",
                }}
              >
                {formatDuration(clip.duration_seconds)} ·{" "}
                {formatBytes(clip.file_size_bytes)} ·{" "}
                {new Date(clip.uploaded_at).toLocaleDateString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenClip(clip)}
              className="btn btn-secondary btn-sm"
              style={{ flexShrink: 0, fontVariantNumeric: "tabular-nums" }}
            >
              💬 {clip.comments_count === 1 ? "1 comment" : `${clip.comments_count} comments`}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

function FeedTab({
  posts,
  error,
  isOwner,
  onMediaClick,
}: {
  /** null while loading */
  posts: Post[] | null;
  error: string | null;
  isOwner: boolean;
  onMediaClick: (url: string, type: "image" | "video") => void;
}) {
  const messageStyle = {
    padding: "48px 0",
    textAlign: "center",
    color: "var(--text-muted)",
    fontSize: "0.9rem",
  } as const;

  if (error) {
    return (
      <div role="alert" style={messageStyle}>
        {error}
      </div>
    );
  }

  if (posts === null) {
    return <div style={messageStyle}>Loading posts…</div>;
  }

  if (posts.length === 0) {
    return (
      <div style={messageStyle}>
        <p style={{ margin: 0 }}>No posts yet.</p>
        {isOwner && (
          <Link
            href="/developer/posts"
            className="btn btn-primary btn-sm"
            style={{ display: "inline-flex", marginTop: "16px" }}
          >
            Write your first post
          </Link>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {posts.map((post) => (
        <PostCard
          key={post.post_id}
          post={post}
          onMediaClick={onMediaClick}
        />
      ))}
    </div>
  );
}

const demoCardStyle: React.CSSProperties = {
  backgroundColor: "var(--bg-secondary)",
  borderRadius: "12px",
  padding: "20px 22px",
  border: "1px solid var(--bg-elevated)",
};

function DemoBadge({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: "0.6875rem",
        fontWeight: 700,
        padding: "2px 8px",
        borderRadius: "4px",
        backgroundColor: "rgba(0,138,255,0.13)",
        color: "var(--accent-primary)",
        border: "1px solid rgba(0,138,255,0.4)",
        letterSpacing: "0.04em",
      }}
    >
      {children}
    </span>
  );
}

/** In-page player. The iframe is only mounted after the player clicks Play,
 * so opening the tab never starts a download or sound on its own. */
function DemoPlayer({
  source,
  autoStart,
}: {
  source: Extract<DemoSource, { kind: "embed" }>;
  /** Set when the player got here by clicking a "Play Demo" button */
  autoStart: boolean;
}) {
  const [started, setStarted] = useState(autoStart);
  useEffect(() => {
    if (autoStart) setStarted(true);
  }, [autoStart]);
  const frameRef = useRef<HTMLDivElement>(null);

  const goFullscreen = () => {
    frameRef.current?.requestFullscreen?.().catch(() => {});
  };

  return (
    <div style={{ ...demoCardStyle, display: "flex", flexDirection: "column", gap: "14px" }}>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontWeight: 600, fontSize: "0.9375rem", color: "var(--text-primary)" }}>
          Playable Demo
        </span>
        <DemoBadge>Plays in Ludera</DemoBadge>
      </div>

      <div
        ref={frameRef}
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "16/9",
          borderRadius: "8px",
          overflow: "hidden",
          backgroundColor: "#000",
        }}
      >
        {started ? (
          <iframe
            src={source.src}
            title="Game demo"
            sandbox={demoSandbox(source)}
            allow="fullscreen; gamepad; autoplay"
            allowFullScreen
            referrerPolicy="no-referrer"
            style={{ width: "100%", height: "100%", border: 0, display: "block" }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setStarted(true)}
            className="btn btn-primary"
            style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)" }}
          >
            ▶ Play in Ludera
          </button>
        )}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
          fontSize: "0.8125rem",
          color: "var(--text-muted)",
        }}
      >
        <span>Click the game to give it keyboard focus.</span>
        <div style={{ display: "flex", gap: "8px" }}>
          {started && (
            <button type="button" onClick={goFullscreen} className="btn btn-secondary btn-sm">
              Fullscreen
            </button>
          )}
          <a
            href={source.src}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary btn-sm"
          >
            Open in new tab ↗
          </a>
        </div>
      </div>
    </div>
  );
}

function DemosTab({ demoUrl, autoStart }: { demoUrl: string | null; autoStart: boolean }) {
  const source = classifyDemo(demoUrl);

  if (source.kind === "none") {
    return (
      <div
        style={{
          padding: "48px 0",
          textAlign: "center",
          color: "var(--text-muted)",
          fontSize: "0.9rem",
        }}
      >
        No demo available yet.
      </div>
    );
  }

  if (source.kind === "embed") return <DemoPlayer source={source} autoStart={autoStart} />;

  // A store page or another site: a plain outbound link, never styled as
  // something that plays here.
  const where = source.kind === "store" ? source.store : new URL(source.href).hostname;
  return (
    <div
      style={{
        ...demoCardStyle,
        display: "flex",
        gap: "16px",
        alignItems: "center",
        flexWrap: "wrap",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: "0.9375rem", color: "var(--text-primary)", marginBottom: "6px" }}>
          Demo on {where}
        </div>
        <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--text-muted)", lineHeight: 1.55 }}>
          This demo is hosted outside Ludera and opens in your browser.
        </p>
      </div>
      <a
        href={source.href}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-secondary btn-sm"
        style={{ flexShrink: 0, whiteSpace: "nowrap" }}
      >
        {demoActionLabel(source)} ↗
      </a>
    </div>
  );
}

function demoStatusLabel(source: DemoSource): string {
  switch (source.kind) {
    case "embed":
      return "Playable here";
    case "store":
      return `On ${source.store}`;
    case "external":
      return "External site";
    case "none":
      return "—";
  }
}

function AboutTab({ game }: { game: Game }) {
  const sc = statusColor(game.status);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      <section>
        <h2
          style={{
            margin: "0 0 10px",
            fontSize: "0.875rem",
            fontWeight: 700,
            color: "var(--text-muted)",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          About the Game
        </h2>
        <p
          style={{
            margin: 0,
            fontSize: "0.9375rem",
            lineHeight: 1.75,
            color: "var(--text-primary)",
            whiteSpace: "pre-line",
          }}
        >
          {game.description ?? "No description provided."}
        </p>
      </section>

      <section>
        <h2
          style={{
            margin: "0 0 12px",
            fontSize: "0.875rem",
            fontWeight: 700,
            color: "var(--text-muted)",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          Details
        </h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
            gap: "10px",
          }}
        >
          {[
            { label: "Status", value: statusLabel(game.status), valueColor: sc },
            { label: "Platform", value: game.platform },
            { label: "Genre", value: game.genre ?? "—" },
            {
              label: "Demo",
              value: demoStatusLabel(classifyDemo(game.demo_url)),
              valueColor: game.demo_url ? "var(--accent-primary)" : undefined,
            },
            {
              label: "Listed",
              value: new Date(game.created_at).toLocaleDateString(),
            },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderRadius: "8px",
                padding: "12px 14px",
              }}
            >
              <div
                style={{
                  fontSize: "0.75rem",
                  color: "var(--text-muted)",
                  marginBottom: "4px",
                }}
              >
                {item.label}
              </div>
              <div
                style={{
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  color: item.valueColor ?? "var(--text-primary)",
                }}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Developer card
// ─────────────────────────────────────────────────────────

function DeveloperCard({
  username,
  studioName,
  profile,
  followers,
  currentUserId,
  developerUserId,
  onFollowChange,
}: {
  username: string;
  studioName: string;
  profile: DeveloperProfile | null;
  followers: number | null;
  currentUserId: string | null;
  developerUserId: string;
  onFollowChange?: (isFollowing: boolean) => void;
}) {
  const avatarUrl = profile?.avatar_url ?? null;
  const bio = profile?.bio ?? null;
  const handle = `@${username}`;

  return (
    <div
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderRadius: "12px",
        padding: "18px 20px",
        border: "1px solid var(--bg-elevated)",
      }}
    >
      <h3
        style={{
          margin: "0 0 14px",
          fontSize: "0.75rem",
          fontWeight: 700,
          color: "var(--text-muted)",
          textTransform: "uppercase",
          letterSpacing: "0.1em",
        }}
      >
        Developer
      </h3>

      <Link
        href={`/user/${username}`}
        style={{
          display: "flex",
          gap: "12px",
          alignItems: "center",
          textDecoration: "none",
          color: "inherit",
        }}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={studioName}
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              objectFit: "cover",
              flexShrink: 0,
              backgroundColor: "var(--bg-elevated)",
            }}
          />
        ) : (
          <div
            aria-hidden="true"
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              backgroundColor: "var(--bg-elevated)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1rem",
              color: "var(--text-muted)",
              flexShrink: 0,
            }}
          >
            {studioName.charAt(0)}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: "0.9rem",
              fontWeight: 600,
              color: "var(--text-primary)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {studioName}
          </div>
          <div
            style={{
              fontSize: "0.8125rem",
              color: "var(--text-muted)",
              marginTop: "1px",
            }}
          >
            {handle}
          </div>
        </div>
      </Link>

      {bio && (
        <p
          style={{
            margin: "12px 0 0",
            fontSize: "0.8125rem",
            color: "var(--text-muted)",
            lineHeight: 1.55,
          }}
        >
          {bio}
        </p>
      )}

      {followers !== null && (
        <p
          style={{
            margin: "10px 0 0",
            fontSize: "0.8125rem",
            color: "var(--text-muted)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <strong style={{ color: "var(--text-primary)" }}>
            {fmt(followers)}
          </strong>{" "}
          followers
        </p>
      )}

      <div style={{ marginTop: "14px", display: "flex", gap: "8px" }}>
        <FollowButton
          userId={developerUserId}
          currentUserId={currentUserId}
          onFollowChange={onFollowChange}
        />
      </div>

      <div
        style={{
          marginTop: "14px",
          paddingTop: "12px",
          borderTop: "1px solid var(--bg-elevated)",
        }}
      >
        <Link
          href={`/user/${username}`}
          style={{
            fontSize: "0.8125rem",
            color: "var(--accent-primary)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          View profile →
        </Link>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────

export default function GameDetailPage() {
  const params = useParams();
  const gameId = params?.gameId as string;

  const [game, setGame] = useState<Game | null>(null);
  const [devProfile, setDevProfile] = useState<DeveloperProfile | null>(null);
  const [followCount, setFollowCount] = useState<FollowersCount | null>(null);
  const [clips, setClips] = useState<FeedClip[]>([]);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [friendsPlaying, setFriendsPlaying] =
    useState<FriendsPlayingData | null>(null);
  const { user } = useSession();
  const currentUserId = user?.user_id ?? null;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ?tab=demos opens the Demos tab; &play=1 also starts the demo (homepage
  // "Play Demo" button)
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<
    "clips" | "posts" | "demos" | "about"
  >(searchParams.get("tab") === "demos" ? "demos" : "clips");
  const [demoAutoStart, setDemoAutoStart] = useState(searchParams.get("play") === "1");
  const tabContentRef = useRef<HTMLElement>(null);

  const playDemo = () => {
    setActiveTab("demos");
    setDemoAutoStart(true);
    tabContentRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const [lightbox, setLightbox] = useState<LightboxState>(null);

  // Stripe Checkout sends the player back with ?donation=...&session_id=...
  const donationReturn = searchParams.get("donation");
  const donationSessionId = searchParams.get("session_id");
  const clearDonationParams = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("donation");
    url.searchParams.delete("session_id");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  const closeLightbox = useCallback(() => setLightbox(null), []);

  // Clip detail view; keeps the card's comment count in sync with the thread.
  const openClip = useCallback((clip: FeedClip) => {
    setLightbox({
      url: clip.playback_url,
      type: "video",
      comments: {
        target: { kind: "clip", id: clip.clip_id },
        onCountChange: (count) =>
          setClips((prev) =>
            prev.map((c) => (c.clip_id === clip.clip_id ? { ...c, comments_count: count } : c)),
          ),
      },
    });
  }, []);

  // Comment notifications link to ?clip=<id>: open that clip and its thread
  // once, after the clips load (not again when its comment count updates).
  const clipParam = useSearchParams().get("clip");
  const openedClipParam = useRef<string | null>(null);
  useEffect(() => {
    if (!clipParam || loading || openedClipParam.current === clipParam) return;
    const clip = clips.find((c) => c.clip_id === clipParam);
    if (!clip) return;
    openedClipParam.current = clipParam;
    setActiveTab("clips");
    openClip(clip);
  }, [clipParam, loading, clips, openClip]);

  useEffect(() => {
    if (!gameId) return;
    let cancelled = false;
    setLoading(true);
    setError("");

    Promise.all([getGame(gameId), fetchFeed(20, 0, gameId)])
      .then(([g, feed]) => {
        if (cancelled) return;
        setGame(g);
        setClips(feed.items);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load game.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [gameId]);

  // Fetch dev profile + follower count once we have the game
  useEffect(() => {
    if (!game?.developer_username) return;
    let cancelled = false;

    Promise.all([
      getDeveloperProfile(game.developer_username),
      getFollowersCount(game.developer_id),
    ])
      .then(([profile, counts]) => {
        if (cancelled) return;
        setDevProfile(profile);
        setFollowCount(counts);
      })
      .catch(() => {
        // Non-fatal — dev card just shows what it has.
      });

    return () => {
      cancelled = true;
    };
  }, [game?.developer_username, game?.developer_id]);

  // Posts by this game's developer, fetched server-side by developer id.
  useEffect(() => {
    const devId = game?.developer_id;
    if (!devId) return;
    let cancelled = false;
    setPosts(null);
    setPostsError(null);
    fetchPostFeed(20, 0, { developerId: devId })
      .then((items) => {
        if (!cancelled) setPosts(items);
      })
      .catch(() => {
        // Never show "No posts yet." for a request that failed.
        if (!cancelled) setPostsError("Couldn't load posts. Please try again later.");
      });
    return () => {
      cancelled = true;
    };
  }, [game?.developer_id]);

  // Friends-playing badge data
  useEffect(() => {
    if (!currentUserId || !gameId) {
      setFriendsPlaying(null);
      return;
    }
    let cancelled = false;
    getFriendsPlayingGame(gameId)
      .then((data) => {
        if (cancelled) return;
        setFriendsPlaying(data);
      })
      .catch(() => {
        // Non-fatal.
      });
    return () => {
      cancelled = true;
    };
  }, [currentUserId, gameId]);

  const isOwner =
    !!game && currentUserId !== null && currentUserId === game.developer_id;
  const isPending = game?.approval_status === "pending_approval";
  const isRejected = game?.approval_status === "rejected";

  const sc = useMemo(() => (game ? statusColor(game.status) : "#008AFF"), [game]);


  const handleFollowChange = useCallback((isFollowing: boolean) => {
    setFollowCount((prev) =>
      prev
        ? {
            ...prev,
            followers_count: Math.max(
              0,
              prev.followers_count + (isFollowing ? 1 : -1),
            ),
          }
        : prev,
    );
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-[var(--text-muted)]">Loading…</p>
      </div>
    );
  }

  if (error || !game) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-[var(--text-muted)]">{error || "Game not found"}</p>
        <Link href="/" className="btn btn-primary">
          Back to Home
        </Link>
      </div>
    );
  }

  const studioName =
    game.studio_name ?? game.developer_username ?? "Unknown studio";
  const username = game.developer_username ?? "";
  const hasCover = !!game.cover_image_url;
  const demo = classifyDemo(game.demo_url);

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--bg-primary)" }}>
      {/* ── Owner pending/rejected banner ──────────────────── */}
      {isOwner && (isPending || isRejected) && (
        <div
          style={{
            padding: "12px 24px",
            backgroundColor: isPending
              ? "rgba(217,119,6,0.12)"
              : "rgba(220,38,38,0.12)",
            borderBottom: isPending
              ? "1px solid rgba(217,119,6,0.4)"
              : "1px solid rgba(220,38,38,0.4)",
            color: isPending ? "#f59e0b" : "#f87171",
            fontSize: "0.875rem",
            textAlign: "center",
          }}
        >
          <strong style={{ fontWeight: 600 }}>
            {isPending ? "Awaiting admin review." : "Game rejected."}
          </strong>{" "}
          {isPending
            ? "This page is only visible to you until an admin approves the game."
            : game.rejection_reason
              ? `Reason: ${game.rejection_reason}`
              : "Visit your developer profile to resubmit."}
        </div>
      )}

      {/* ── Cover banner ───────────────────────────────────── */}
      <div
        style={{
          width: "100%",
          height: "265px",
          overflow: "hidden",
          backgroundColor: "var(--bg-elevated)",
        }}
      >
        {hasCover ? (
          <img
            src={game.cover_image_url!}
            alt={`${game.title} cover`}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
        ) : (
          <div
            aria-hidden="true"
            style={{
              width: "100%",
              height: "100%",
              background: coverGradient(game.title),
            }}
          />
        )}
      </div>

      {/* ── Header (title + status + dev attribution + dev card) ── */}
      <div
        style={{
          maxWidth: "1100px",
          margin: "0 auto",
          padding: "32px 24px 0",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 272px",
            gap: "24px",
            alignItems: "start",
          }}
        >
          {/* LEFT */}
          <div>
            <div
              style={{
                display: "flex",
                gap: "20px",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      flexWrap: "wrap",
                    }}
                  >
                    <h1
                      style={{
                        margin: 0,
                        fontSize: "1.75rem",
                        fontWeight: 700,
                        lineHeight: 1.15,
                        color: "var(--text-primary)",
                      }}
                    >
                      {game.title}
                    </h1>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        padding: "3px 10px",
                        borderRadius: "6px",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        backgroundColor: `${sc}1a`,
                        color: sc,
                        border: `1px solid ${sc}44`,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {statusLabel(game.status)}
                    </span>
                    <FollowGameButton gameId={gameId} currentUserId={currentUserId} />
                    <SaveGameButton gameId={gameId} currentUserId={currentUserId} />
                  </div>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: "0.875rem",
                      color: "var(--text-muted)",
                    }}
                  >
                    by{" "}
                    {username ? (
                      <Link
                        href={`/user/${username}`}
                        style={{ color: "var(--accent-primary)" }}
                      >
                        {studioName}
                      </Link>
                    ) : (
                      <span>{studioName}</span>
                    )}
                  </p>
                </div>

                {friendsPlaying &&
                  friendsPlaying.friends_playing.length > 0 && (
                    <FriendsPlayingTag
                      friends={friendsPlaying.friends_playing}
                      variant="full"
                    />
                  )}
              </div>
            </div>

            {game.description && (
              <p
                style={{
                  margin: "20px 0 0",
                  fontSize: "0.9375rem",
                  lineHeight: 1.65,
                  color: "var(--text-primary)",
                  maxWidth: "640px",
                }}
              >
                {game.description}
              </p>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "max-content 1fr",
                columnGap: "16px",
                rowGap: "12px",
                marginTop: "24px",
                marginBottom: "32px",
                alignItems: "start",
              }}
            >
              <span
                style={{
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  color: "var(--text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  paddingTop: "4px",
                  whiteSpace: "nowrap",
                }}
              >
                Platform
              </span>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <Tag bg="var(--bg-elevated)" color="var(--text-muted)">
                  {game.platform}
                </Tag>
              </div>

              {game.genre && (
                <>
                  <span
                    style={{
                      fontSize: "0.8125rem",
                      fontWeight: 700,
                      color: "var(--text-muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.1em",
                      paddingTop: "4px",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Genre
                  </span>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <Link
                      href={`/search?genre=${encodeURIComponent(game.genre)}`}
                      style={{ textDecoration: "none" }}
                    >
                      <Tag
                        bg="var(--bg-elevated)"
                        color="var(--accent-primary)"
                        border="1px solid var(--accent-primary)"
                      >
                        {game.genre}
                      </Tag>
                    </Link>
                  </div>
                </>
              )}

              {devProfile &&
                (devProfile.steam_url ||
                  devProfile.itch_url ||
                  devProfile.twitter_url) && (
                  <>
                    <span
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        color: "var(--text-muted)",
                        textTransform: "uppercase",
                        letterSpacing: "0.1em",
                        paddingTop: "4px",
                        whiteSpace: "nowrap",
                      }}
                    >
                      Socials
                    </span>
                    <div
                      style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
                    >
                      {devProfile.steam_url && (
                        <a
                          href={devProfile.steam_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={socialLinkStyle}
                        >
                          Steam
                        </a>
                      )}
                      {devProfile.itch_url && (
                        <a
                          href={devProfile.itch_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={socialLinkStyle}
                        >
                          itch.io
                        </a>
                      )}
                      {devProfile.twitter_url && (
                        <a
                          href={devProfile.twitter_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={socialLinkStyle}
                        >
                          X / Twitter
                        </a>
                      )}
                    </div>
                  </>
                )}
            </div>
          </div>

          {/* RIGHT: Developer card */}
          {username && (
            <DeveloperCard
              username={username}
              studioName={studioName}
              profile={devProfile}
              followers={followCount?.followers_count ?? null}
              currentUserId={currentUserId}
              developerUserId={game.developer_id}
              onFollowChange={handleFollowChange}
            />
          )}
        </div>
      </div>

      {/* ── TABS ───────────────────────────────────────────── */}
      <div
        style={{
          borderBottom: "1px solid var(--bg-elevated)",
          position: "sticky",
          top: `${HEADER_H}px`,
          zIndex: 30,
          backgroundColor: "var(--bg-primary)",
        }}
      >
        <div
          style={{
            maxWidth: "1100px",
            margin: "0 auto",
            padding: "0 24px",
            display: "flex",
          }}
        >
          {(["clips", "posts", "demos", "about"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: "13px 20px",
                background: "none",
                border: "none",
                fontWeight: 500,
                borderBottom:
                  activeTab === tab
                    ? "2px solid var(--accent-primary)"
                    : "2px solid transparent",
                marginBottom: "-1px",
                cursor: "pointer",
                fontSize: "0.875rem",
                color:
                  activeTab === tab
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
                transition: "color 150ms ease",
                textTransform: "capitalize",
                fontFamily: "var(--font-geist-mono), monospace",
              }}
            >
              {tab}
              {tab === "clips" && clips.length > 0 && (
                <span style={{ marginLeft: 6, color: "var(--text-muted)" }}>
                  {clips.length}
                </span>
              )}
              {tab === "posts" && posts && posts.length > 0 && (
                <span style={{ marginLeft: 6, color: "var(--text-muted)" }}>
                  {posts.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab content ────────────────────────────────────── */}
      <div
        style={{
          maxWidth: "1100px",
          margin: "0 auto",
          padding: `${CONTENT_PAD}px 24px 64px`,
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 272px",
            gap: "24px",
            alignItems: "start",
          }}
        >
          <main
            ref={tabContentRef}
            style={{ scrollMarginTop: `${HEADER_H + TAB_BAR_H + CONTENT_PAD}px` }}
          >
            {activeTab === "clips" && (
              <ClipsTab clips={clips} onOpenClip={openClip} />
            )}
            {activeTab === "posts" && (
              <FeedTab
                posts={posts}
                error={postsError}
                isOwner={isOwner}
                onMediaClick={(url, type) => setLightbox({ url, type })}
              />
            )}
            {activeTab === "demos" && <DemosTab demoUrl={game.demo_url} autoStart={demoAutoStart} />}
            {activeTab === "about" && <AboutTab game={game} />}
          </main>

          <aside
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              position: "sticky",
              top: `${HEADER_H + TAB_BAR_H + CONTENT_PAD}px`,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderRadius: "12px",
                padding: "16px 18px",
                border: "1px solid var(--bg-elevated)",
              }}
            >
              <h3
                style={{
                  margin: "0 0 12px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                }}
              >
                Quick Info
              </h3>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                {[
                  { k: "Status", v: statusLabel(game.status), vc: sc },
                  { k: "Platform", v: game.platform, vc: undefined },
                  { k: "Genre", v: game.genre ?? "—", vc: undefined },
                  { k: "Clips", v: String(clips.length), vc: undefined },
                  {
                    k: "Listed",
                    v: new Date(game.created_at).toLocaleDateString(),
                    vc: undefined,
                  },
                ].map((item) => (
                  <div
                    key={item.k}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      gap: "8px",
                      fontSize: "0.8125rem",
                    }}
                  >
                    <span
                      style={{ color: "var(--text-muted)", flexShrink: 0 }}
                    >
                      {item.k}
                    </span>
                    <span
                      style={{
                        color: item.vc ?? "var(--text-primary)",
                        fontWeight: 500,
                        textAlign: "right",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {item.v}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <FundingCard
              gameId={gameId}
              isOwner={isOwner}
              currentUserId={currentUserId}
              returnStatus={donationReturn}
              returnSessionId={donationSessionId}
              onReturnHandled={clearDonationParams}
            />

            {demo.kind !== "none" && (
              <div
                style={{
                  backgroundColor: "rgba(0,138,255,0.07)",
                  borderRadius: "12px",
                  padding: "16px 18px",
                  border: "1px solid rgba(0,138,255,0.18)",
                  textAlign: "center",
                }}
              >
                <p
                  style={{
                    margin: "0 0 12px",
                    fontSize: "0.8125rem",
                    color: "var(--text-muted)",
                    lineHeight: 1.55,
                  }}
                >
                  {demo.kind === "embed" ? "Free demo, plays right here" : "Free demo available"}
                </p>
                {demo.kind === "embed" ? (
                  <button
                    type="button"
                    onClick={playDemo}
                    className="btn btn-primary"
                    style={{ width: "100%", fontSize: "0.875rem" }}
                  >
                    ▶ Play Demo
                  </button>
                ) : (
                  <a
                    href={demo.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                    style={{ width: "100%", fontSize: "0.875rem" }}
                  >
                    {demoActionLabel(demo)} ↗
                  </a>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>

      <Lightbox media={lightbox} onClose={closeLightbox} />
    </div>
  );
}

const socialLinkStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  padding: "4px 12px",
  borderRadius: "6px",
  fontSize: "0.8125rem",
  color: "var(--text-muted)",
  border: "1px solid var(--bg-elevated)",
  textDecoration: "none",
  transition: "color 150ms ease, border-color 150ms ease",
};
