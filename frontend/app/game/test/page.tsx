"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";

// ─────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────

type PollOption = { label: string; votes: number };

type Post = {
  id: number;
  author: string;
  handle: string;
  avatarUrl: string;
  time: string;
  content: string;
  tags: string[];
  mediaUrl: string | null;
  mediaType: "image" | "video" | null;
  likes: number;
  comments: number;
  shares: number;
  views: number | null;
  poll?: { options: PollOption[] };
};

type Demo = {
  id: number;
  name: string;
  description: string;
  size: string;
  platforms: string[];
  updated: string;
  tag: string;
  tagColor: string;
  downloads: number;
};

type LightboxState = { url: string; type: "image" | "video" } | null;

// ─────────────────────────────────────────────────────────
// Mock Data
// ─────────────────────────────────────────────────────────

const GAME = {
  name: "Hollow Siege",
  tagline:
    "A dark metroidvania set in a dying empire. Every choice echoes through stone.",
  coverUrl:
    "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1400&h=400&fit=crop&q=80",
  avatarUrl:
    "https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=200&h=200&fit=crop",
  developer: "NightOwl Studio",
  developerHandle: "@nightowl",
  stats: { followers: 12400, posts: 87, likes: 94200, wishlists: 8300 },
  links: {
    discord: "#",
    steam: "#",
    twitter: "#",
    reddit: "#",
  },
  genres: ["Metroidvania", "Action-RPG"],
  modes: ["Single-player", "Co-op"],
  status: "In Development",
  platforms: ["Windows", "Linux", "macOS"],
  achievements: [
    { icon: "🏆", text: "Featured at Ludera Showcase 2026" },
    { icon: "🥇", text: "Best Debut — Indie Jam 2025" },
    { icon: "📰", text: '"A haunting must-play" — IndieWire' },
  ],
};

const DEVELOPER = {
  name: "NightOwl Studio",
  handle: "@nightowl",
  avatarUrl:
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=80&h=80&fit=crop&crop=faces",
  bio: "Indie studio of 3. Crafting dark, story-driven experiences.",
  followers: 4200,
  profileUrl: "/user/nightowl",
};

const POSTS: Post[] = [
  {
    id: 1,
    author: "NightOwl Studio",
    handle: "@nightowl",
    avatarUrl:
      "https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=40&h=40&fit=crop",
    time: "2h ago",
    content:
      "New area reveal — The Ashen Crypts. 👁️ Where secrets go to die.",
    tags: ["#metroidvania", "#indiedev", "#HollowSiege"],
    mediaUrl:
      "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=800&h=420&fit=crop",
    mediaType: "image",
    likes: 2841,
    comments: 143,
    shares: 67,
    views: 18200,
  },
  {
    id: 2,
    author: "NightOwl Studio",
    handle: "@nightowl",
    avatarUrl:
      "https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=40&h=40&fit=crop",
    time: "1d ago",
    content:
      "Patch 0.4.2 is live on the demo branch.\n\n• Fixed ledge grab jank near boss rooms\n• Improved enemy AI pathfinding in narrow corridors\n• New SFX for the Warden encounter\n\nFull notes in the Demos tab.",
    tags: ["#patchnotes", "#HollowSiege"],
    mediaUrl: null,
    mediaType: null,
    likes: 1203,
    comments: 89,
    shares: 34,
    views: null,
  },
  {
    id: 3,
    author: "NightOwl Studio",
    handle: "@nightowl",
    avatarUrl:
      "https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=40&h=40&fit=crop",
    time: "3d ago",
    content: "Concept art drop — the Warden boss. Which design do you prefer?",
    tags: ["#conceptart", "#bossdesign", "#indiegames"],
    mediaUrl:
      "https://images.unsplash.com/photo-1560419015-7c427e8ae5ba?w=800&h=500&fit=crop",
    mediaType: "image",
    likes: 5621,
    comments: 312,
    shares: 189,
    views: null,
    poll: {
      options: [
        { label: "Version A — Armored", votes: 1240 },
        { label: "Version B — Ethereal", votes: 2180 },
      ],
    },
  },
  {
    id: 4,
    author: "NightOwl Studio",
    handle: "@nightowl",
    avatarUrl:
      "https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=40&h=40&fit=crop",
    time: "1w ago",
    content:
      "Official Announcement Trailer — coming to Steam 2026. Wishlist now! 🗡️",
    tags: ["#trailer", "#HollowSiege", "@LuderaOfficial"],
    mediaUrl:
      "https://images.unsplash.com/photo-1504639725590-34d0984388bd?w=800&h=450&fit=crop",
    mediaType: "video",
    likes: 9834,
    comments: 567,
    shares: 423,
    views: 84100,
  },
];

const DEMOS: Demo[] = [
  {
    id: 1,
    name: "Main Demo v0.4.2",
    description:
      "Current public demo. Includes the prologue and the first two zones.",
    size: "1.2 GB",
    platforms: ["Windows", "Linux"],
    updated: "2 days ago",
    tag: "Latest",
    tagColor: "#008AFF",
    downloads: 14200,
  },
  {
    id: 2,
    name: "Experimental Branch",
    description:
      "Bleeding-edge builds. May contain bugs. Co-op networking test included.",
    size: "1.4 GB",
    platforms: ["Windows"],
    updated: "6 hours ago",
    tag: "Experimental",
    tagColor: "#FFB400",
    downloads: 3100,
  },
  {
    id: 3,
    name: "Ludera Jam Build 2024",
    description:
      "Original jam submission. Where it all started — raw and unpolished.",
    size: "340 MB",
    platforms: ["Windows", "macOS"],
    updated: "8 months ago",
    tag: "Archive",
    tagColor: "#847E7E",
    downloads: 7800,
  },
];

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function statusColor(s: string): string {
  if (s === "Released") return "#4CAF50";
  if (s === "Early Access") return "#FFB400";
  return "#008AFF";
}


// Header height constant — keep in sync with SiteHeader.tsx
const HEADER_H = 57;

// ─────────────────────────────────────────────────────────
// Shared: Tag chip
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
// Lightbox modal
// ─────────────────────────────────────────────────────────

function Lightbox({
  media,
  onClose,
}: {
  media: LightboxState;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!media) return;

    // Lock scroll
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [media, onClose]);

  if (!media) return null;

  return (
    <>
      {/* Keyframe styles injected once */}
      <style>{`
        @keyframes lb-backdrop { from { opacity: 0 } to { opacity: 1 } }
        @keyframes lb-media    { from { opacity: 0; transform: scale(0.95) } to { opacity: 1; transform: scale(1) } }
      `}</style>

      {/* Backdrop */}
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
          animation: "lb-backdrop 200ms cubic-bezier(0.215, 0.61, 0.355, 1)",
        }}
      >
        {/* Close button */}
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
            lineHeight: 1,
            padding: "8px",
            minWidth: "44px",
            minHeight: "44px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "50%",
            transition: "background 150ms ease, color 150ms ease",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.backgroundColor =
              "rgba(255,255,255,0.1)";
            (e.currentTarget as HTMLElement).style.color = "#fff";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.backgroundColor =
              "transparent";
            (e.currentTarget as HTMLElement).style.color =
              "rgba(255,255,255,0.75)";
          }}
        >
          ✕
        </button>

        {/* Media */}
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "relative",
            maxWidth: "92vw",
            maxHeight: "92vh",
            animation:
              "lb-media 220ms cubic-bezier(0.215, 0.61, 0.355, 1)",
          }}
        >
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

          {/* Video overlay */}
          {media.type === "video" && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "12px",
                backgroundColor: "rgba(0,0,0,0.42)",
                borderRadius: "6px",
              }}
            >
              <div
                style={{
                  width: "72px",
                  height: "72px",
                  borderRadius: "50%",
                  backgroundColor: "rgba(255,255,255,0.12)",
                  backdropFilter: "blur(8px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.75rem",
                  color: "#fff",
                }}
              >
                ▶
              </div>
              <span
                style={{
                  fontSize: "0.8rem",
                  color: "rgba(255,255,255,0.55)",
                  fontFamily: "var(--font-geist-mono), monospace",
                  letterSpacing: "0.04em",
                }}
              >
                video player coming soon
              </span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────
// Achievements panel
// ─────────────────────────────────────────────────────────

function AchievementsPanel({
  achievements,
}: {
  achievements: typeof GAME.achievements;
}) {
  if (achievements.length === 0) return null;

  return (
    <div style={{ marginTop: "4px", marginBottom: "32px" }}>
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
        Recognition
      </h3>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {achievements.map((a, i) => (
          <div
            key={i}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 14px",
              borderRadius: "8px",
              backgroundColor: "var(--bg-secondary)",
              border: "1px solid var(--bg-elevated)",
              fontSize: "0.8125rem",
              color: "var(--text-primary)",
              lineHeight: 1.3,
            }}
          >
            <span style={{ fontSize: "1rem", lineHeight: 1, flexShrink: 0 }}>
              {a.icon}
            </span>
            <span>{a.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Developer card
// ─────────────────────────────────────────────────────────

function DeveloperCard({
  developer,
}: {
  developer: typeof DEVELOPER;
}) {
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

      {/* Profile row */}
      <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
        <img
          src={developer.avatarUrl}
          alt={developer.name}
          style={{
            width: "44px",
            height: "44px",
            borderRadius: "50%",
            objectFit: "cover",
            flexShrink: 0,
            backgroundColor: "var(--bg-elevated)",
          }}
        />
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
            {developer.name}
          </div>
          <div
            style={{
              fontSize: "0.8125rem",
              color: "var(--text-muted)",
              marginTop: "1px",
            }}
          >
            {developer.handle}
          </div>
        </div>
      </div>

      {/* Bio */}
      <p
        style={{
          margin: "12px 0 0",
          fontSize: "0.8125rem",
          color: "var(--text-muted)",
          lineHeight: 1.55,
        }}
      >
        {developer.bio}
      </p>

      {/* View profile link */}
      <div
        style={{
          marginTop: "14px",
          paddingTop: "12px",
          borderTop: "1px solid var(--bg-elevated)",
        }}
      >
        <Link
          href={developer.profileUrl}
          style={{
            fontSize: "0.8125rem",
            color: "var(--accent-primary)",
            textDecoration: "none",
            fontWeight: 500,
            transition: "color 150ms ease",
          }}
          onMouseEnter={(e) =>
            ((e.currentTarget as HTMLElement).style.color =
              "var(--accent-primary-hover)")
          }
          onMouseLeave={(e) =>
            ((e.currentTarget as HTMLElement).style.color =
              "var(--accent-primary)")
          }
        >
          View profile →
        </Link>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Action button (like / comment / share)
// Design: fixed-width icon so toggling ♡↔♥ causes zero layout shift.
//         tabular-nums so count digits never shift width.
// ─────────────────────────────────────────────────────────

function ActionBtn({
  icon,
  count,
  onClick,
  active = false,
  activeColor = "var(--accent-primary)",
}: {
  icon: string;
  count: number;
  onClick: () => void;
  active?: boolean;
  activeColor?: string;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        background: "none",
        border: "none",
        color: active ? activeColor : "var(--text-muted)",
        cursor: "pointer",
        fontSize: "0.875rem",
        transition: "color 150ms ease",
        fontFamily: "var(--font-geist-mono), monospace",
        padding: 0,
        /* Prevent any size change on click */
        userSelect: "none",
      }}
    >
      {/* Fixed-width icon container — ♡ and ♥ render identically sized */}
      <span
        style={{
          display: "inline-block",
          width: "1.1em",
          textAlign: "center",
          lineHeight: 1,
          fontSize: "1rem",
          flexShrink: 0,
        }}
      >
        {icon}
      </span>
      {/* tabular-nums keeps digit widths stable when count changes */}
      <span style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(count)}</span>
    </button>
  );
}

// ─────────────────────────────────────────────────────────
// Post card
// ─────────────────────────────────────────────────────────

function PostCard({
  post,
  liked,
  onLike,
  pollVote,
  onVote,
  onMediaClick,
}: {
  post: Post;
  liked: boolean;
  onLike: () => void;
  pollVote: number | undefined;
  onVote: (idx: number) => void;
  onMediaClick: (url: string, type: "image" | "video") => void;
}) {
  const totalVotes = post.poll
    ? post.poll.options.reduce((s, o) => s + o.votes, 0)
    : 0;

  return (
    <article
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderRadius: "14px",
        padding: "22px 24px",
        border: "1px solid var(--bg-elevated)",
      }}
    >
      {/* ── Author row with separator below ── */}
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
        <img
          src={post.avatarUrl}
          alt={post.author}
          style={{
            width: "36px",
            height: "36px",
            borderRadius: "50%",
            objectFit: "cover",
            flexShrink: 0,
          }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <span
            style={{
              fontWeight: 600,
              fontSize: "0.875rem",
              color: "var(--text-primary)",
            }}
          >
            {post.author}
          </span>{" "}
          <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
            {post.handle} · {post.time}
          </span>
        </div>
        {post.mediaType === "video" && (
          <span
            style={{
              fontSize: "0.6875rem",
              fontWeight: 700,
              padding: "2px 8px",
              borderRadius: "4px",
              backgroundColor: "rgba(0,138,255,0.12)",
              color: "var(--accent-primary)",
              letterSpacing: "0.05em",
              flexShrink: 0,
            }}
          >
            VIDEO
          </span>
        )}
      </div>

      {/* ── Content text ── */}
      <p
        style={{
          margin: "0 0 10px",
          fontSize: "0.9375rem",
          lineHeight: 1.6,
          color: "var(--text-primary)",
          whiteSpace: "pre-line",
        }}
      >
        {post.content}
      </p>

      {/* ── Hashtags ── */}
      <div
        style={{
          display: "flex",
          gap: "8px",
          flexWrap: "wrap",
          marginBottom: post.mediaUrl || post.poll ? "14px" : "0",
        }}
      >
        {post.tags.map((t) => (
          <span
            key={t}
            style={{ fontSize: "0.8125rem", color: "var(--accent-primary)" }}
          >
            {t}
          </span>
        ))}
      </div>

      {/* ── Media (clickable → lightbox) ── */}
      {post.mediaUrl && (
        <div
          onClick={() =>
            onMediaClick(post.mediaUrl!, post.mediaType as "image" | "video")
          }
          title={
            post.mediaType === "video"
              ? "Click to preview video"
              : "Click to view full image"
          }
          style={{
            borderRadius: "8px",
            overflow: "hidden",
            marginBottom: post.poll ? "14px" : "0",
            position: "relative",
            backgroundColor: "var(--bg-elevated)",
            cursor: "pointer",
          }}
        >
          <img
            src={post.mediaUrl}
            alt="Post media"
            style={{
              width: "100%",
              display: "block",
              maxHeight: "420px",
              objectFit: "cover",
              /* Subtle zoom-in cue on hover via CSS — no layout shift */
              transition: "transform 200ms ease",
            }}
            onMouseEnter={(e) =>
              ((e.currentTarget as HTMLElement).style.transform = "scale(1.015)")
            }
            onMouseLeave={(e) =>
              ((e.currentTarget as HTMLElement).style.transform = "scale(1)")
            }
          />

          {/* Video play overlay */}
          {post.mediaType === "video" && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "rgba(0,0,0,0.28)",
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  width: "52px",
                  height: "52px",
                  borderRadius: "50%",
                  backgroundColor: "rgba(255,255,255,0.12)",
                  backdropFilter: "blur(4px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.2rem",
                  color: "#fff",
                }}
              >
                ▶
              </div>
            </div>
          )}

        </div>
      )}

      {/* ── Poll ── */}
      {post.poll && (
        <div
          style={{
            borderRadius: "8px",
            border: "1px solid var(--bg-elevated)",
            overflow: "hidden",
          }}
        >
          {post.poll.options.map((opt, idx) => {
            const pct =
              totalVotes > 0
                ? Math.round((opt.votes / totalVotes) * 100)
                : 0;
            const voted = pollVote === idx;
            const hasVoted = pollVote !== undefined;
            return (
              <button
                key={idx}
                onClick={() => !hasVoted && onVote(idx)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "11px 14px",
                  background: hasVoted
                    ? `linear-gradient(to right, ${
                        voted
                          ? "rgba(0,138,255,0.2)"
                          : "rgba(132,126,126,0.1)"
                      } ${pct}%, transparent ${pct}%)`
                    : "var(--bg-elevated)",
                  border: "none",
                  borderBottom:
                    idx === 0 ? "1px solid var(--bg-primary)" : "none",
                  cursor: hasVoted ? "default" : "pointer",
                  color: "var(--text-primary)",
                  fontFamily: "var(--font-geist-mono), monospace",
                  fontSize: "0.875rem",
                  transition: "background 200ms ease",
                }}
              >
                <span
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span>
                    {voted && (
                      <span
                        style={{
                          color: "var(--accent-primary)",
                          marginRight: "6px",
                        }}
                      >
                        ✓
                      </span>
                    )}
                    {opt.label}
                  </span>
                  {hasVoted && (
                    <span
                      style={{
                        color: "var(--text-muted)",
                        fontSize: "0.8125rem",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {pct}%
                    </span>
                  )}
                </span>
              </button>
            );
          })}
          {pollVote !== undefined && (
            <div
              style={{
                padding: "6px 14px",
                fontSize: "0.75rem",
                color: "var(--text-muted)",
                backgroundColor: "var(--bg-elevated)",
              }}
            >
              {fmt(totalVotes)} votes total
            </div>
          )}
        </div>
      )}

      {/* ── Engagement row ── */}
      <div
        style={{
          display: "flex",
          gap: "20px",
          marginTop: "16px",
          paddingTop: "14px",
          borderTop: "1px solid var(--bg-elevated)",
          alignItems: "center",
        }}
      >
        <ActionBtn
          icon={liked ? "♥" : "♡"}
          count={post.likes + (liked ? 1 : 0)}
          onClick={onLike}
          active={liked}
          activeColor="#e03f6a"
        />
        <ActionBtn icon="💬" count={post.comments} onClick={() => {}} />
        <ActionBtn icon="↗" count={post.shares} onClick={() => {}} />
        {post.views != null && (
          <span
            style={{
              marginLeft: "auto",
              fontSize: "0.8125rem",
              color: "var(--text-muted)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {fmt(post.views)} views
          </span>
        )}
      </div>
    </article>
  );
}

// ─────────────────────────────────────────────────────────
// Tab: Feed
// ─────────────────────────────────────────────────────────

function FeedTab({
  posts,
  likedPosts,
  onLike,
  pollVotes,
  onVote,
  onMediaClick,
}: {
  posts: Post[];
  likedPosts: Set<number>;
  onLike: (id: number) => void;
  pollVotes: Record<number, number>;
  onVote: (postId: number, optIdx: number) => void;
  onMediaClick: (url: string, type: "image" | "video") => void;
}) {
  if (posts.length === 0) {
    return (
      <div
        style={{
          padding: "48px 0",
          textAlign: "center",
          color: "var(--text-muted)",
          fontSize: "0.9rem",
        }}
      >
        No posts yet.
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          liked={likedPosts.has(post.id)}
          onLike={() => onLike(post.id)}
          pollVote={pollVotes[post.id]}
          onVote={(idx) => onVote(post.id, idx)}
          onMediaClick={onMediaClick}
        />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Tab: Demos
// ─────────────────────────────────────────────────────────

function DemosTab({ demos }: { demos: Demo[] }) {
  if (demos.length === 0) {
    return (
      <div
        style={{
          padding: "48px 0",
          textAlign: "center",
          color: "var(--text-muted)",
          fontSize: "0.9rem",
        }}
      >
        No demos available yet.
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      {demos.map((demo) => (
        <div
          key={demo.id}
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderRadius: "12px",
            padding: "20px 22px",
            border: "1px solid var(--bg-elevated)",
            display: "flex",
            gap: "16px",
            alignItems: "flex-start",
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                gap: "10px",
                alignItems: "center",
                marginBottom: "6px",
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontWeight: 600,
                  fontSize: "0.9375rem",
                  color: "var(--text-primary)",
                }}
              >
                {demo.name}
              </span>
              <span
                style={{
                  fontSize: "0.6875rem",
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: "4px",
                  backgroundColor: `${demo.tagColor}22`,
                  color: demo.tagColor,
                  border: `1px solid ${demo.tagColor}44`,
                  letterSpacing: "0.04em",
                }}
              >
                {demo.tag}
              </span>
            </div>
            <p
              style={{
                margin: "0 0 12px",
                fontSize: "0.875rem",
                color: "var(--text-muted)",
                lineHeight: 1.55,
              }}
            >
              {demo.description}
            </p>
            <div
              style={{
                display: "flex",
                gap: "16px",
                flexWrap: "wrap",
                fontSize: "0.8125rem",
                color: "var(--text-muted)",
              }}
            >
              <span>
                {demo.platforms
                  .join("  ·  ")}
              </span>
              <span>{demo.size}</span>
              <span>Updated {demo.updated}</span>
              <span
                style={{ fontVariantNumeric: "tabular-nums" }}
              >{fmt(demo.downloads)} downloads</span>
            </div>
          </div>
          <button
            className="btn btn-primary btn-sm"
            style={{ flexShrink: 0, whiteSpace: "nowrap" }}
          >
            Download
          </button>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Tab: About
// ─────────────────────────────────────────────────────────

function AboutTab({ game }: { game: typeof GAME }) {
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
          }}
        >
          Hollow Siege is a handcrafted 2D metroidvania set in the crumbling
          empire of Aldrath. Explore sprawling, interconnected ruins. Master a
          fluid combat system built around parries, ripostes, and ability
          combos. Every discovery reshapes the world and the people left in it.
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
          Key Features
        </h2>
        <ul
          style={{
            margin: 0,
            paddingLeft: 0,
            listStyle: "none",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          {[
            "40+ hours of handcrafted content across 8 interconnected zones",
            "Fluid combat: parry, riposte, and 30+ learnable abilities",
            "Branching storylines with 4 distinct endings",
            "Full co-op support for up to 2 players online",
            "Original soundtrack by Mira Ashby — 80+ tracks",
            "Built with Godot 4 — lightweight and mod-friendly",
          ].map((f) => (
            <li
              key={f}
              style={{
                display: "flex",
                gap: "10px",
                fontSize: "0.9rem",
                color: "var(--text-primary)",
                lineHeight: 1.55,
              }}
            >
              <span
                style={{ color: "var(--accent-primary)", flexShrink: 0 }}
              >
                →
              </span>
              {f}
            </li>
          ))}
        </ul>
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
            { label: "Engine", value: "Godot 4" },
            { label: "Release Target", value: "Q3 2026" },
            { label: "Status", value: game.status, valueColor: sc },
            { label: "Platforms", value: game.platforms.join(", ") },
            { label: "Multiplayer", value: "2-player co-op (online)" },
            { label: "Age Rating", value: "PEGI 16" },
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
          FAQ
        </h2>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {[
            {
              q: "Is there a demo available?",
              a: "Yes — download it from the Demos tab. Available on Windows and Linux.",
            },
            {
              q: "Will there be controller support?",
              a: "Full controller support on all platforms, including Steam Deck.",
            },
            {
              q: "Does co-op affect the story?",
              a: "Co-op has dedicated dialogue and some exclusive encounters, but the core story is intact.",
            },
            {
              q: "What is the target release window?",
              a: "Q3 2026, with an Early Access phase planned beforehand.",
            },
          ].map((item) => (
            <div
              key={item.q}
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderRadius: "8px",
                padding: "14px 16px",
                border: "1px solid var(--bg-elevated)",
              }}
            >
              <div
                style={{
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  marginBottom: "6px",
                }}
              >
                {item.q}
              </div>
              <div
                style={{
                  fontSize: "0.875rem",
                  color: "var(--text-muted)",
                  lineHeight: 1.6,
                }}
              >
                {item.a}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────────────────

export default function GameTestPage() {
  const [activeTab, setActiveTab] = useState<"feed" | "demos" | "about">(
    "feed"
  );
  const [following, setFollowing] = useState(false);
  const [likedPosts, setLikedPosts] = useState<Set<number>>(new Set());
  const [pollVotes, setPollVotes] = useState<Record<number, number>>({});
  const [lightbox, setLightbox] = useState<LightboxState>(null);

  const closeLightbox = useCallback(() => setLightbox(null), []);

  function toggleLike(id: number) {
    setLikedPosts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const sc = statusColor(GAME.status);
  // Tab bar height for sticky offset calculations
  const TAB_BAR_H = 46;
  const CONTENT_PAD = 28;

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--bg-primary)" }}>
      {/* ── COVER IMAGE — no gradient, hard edge ──────────── */}
      <div
        style={{
          width: "100%",
          height: "265px",
          overflow: "hidden",
          backgroundColor: "var(--bg-elevated)",
        }}
      >
        <img
          src={GAME.coverUrl}
          alt="Cover"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
          }}
        />
      </div>

      {/* ── PROFILE INFO AREA ─────────────────────────────── */}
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
          {/* ── LEFT: avatar → name/status → bio → stats → tags → links ── */}
          <div>
            {/* Avatar + name row */}
            <div
              style={{
                display: "flex",
                gap: "20px",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <img
                src={GAME.avatarUrl}
                alt={GAME.name}
                style={{
                  width: "96px",
                  height: "96px",
                  borderRadius: "50%",
                  objectFit: "cover",
                  border: "3px solid var(--bg-elevated)",
                  backgroundColor: "var(--bg-elevated)",
                  flexShrink: 0,
                }}
              />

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
                {/* Name + status badge inline */}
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
                        fontSize: "1.5rem",
                        fontWeight: 700,
                        lineHeight: 1.15,
                        color: "var(--text-primary)",
                      }}
                    >
                      {GAME.name}
                    </h1>
                    {/* Status badge — lives next to the name */}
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
                      {GAME.status}
                    </span>
                  </div>
                  <p
                    style={{
                      margin: "3px 0 0",
                      fontSize: "0.8125rem",
                      color: "var(--text-muted)",
                    }}
                  >
                    by{" "}
                    <span style={{ color: "var(--accent-primary)" }}>
                      {GAME.developer}
                    </span>
                  </p>
                </div>

                {/* CTA buttons */}
                <div
                  style={{
                    display: "flex",
                    gap: "8px",
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    onClick={() => setFollowing(!following)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      padding: "9px 16px",
                      borderRadius: "8px",
                      fontSize: "0.875rem",
                      fontWeight: 500,
                      cursor: "pointer",
                      border: following
                        ? "1px solid var(--bg-elevated)"
                        : "1px solid var(--accent-primary)",
                      backgroundColor: following
                        ? "var(--bg-elevated)"
                        : "transparent",
                      color: following
                        ? "var(--text-muted)"
                        : "var(--accent-primary)",
                      transition: "all 150ms ease",
                      fontFamily: "var(--font-geist-mono), monospace",
                    }}
                  >
                    {following ? "Following" : "+ Follow"}
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    aria-label="Share"
                    style={{ padding: "9px 14px" }}
                  >
                    ↗
                  </button>
                </div>
              </div>
            </div>

            {/* Bio */}
            <p
              style={{
                margin: "20px 0 0",
                fontSize: "0.9375rem",
                lineHeight: 1.65,
                color: "var(--text-primary)",
                maxWidth: "580px",
              }}
            >
              {GAME.tagline}
            </p>

            {/* Stats */}
            <div
              style={{
                display: "flex",
                gap: "28px",
                marginTop: "20px",
                flexWrap: "wrap",
              }}
            >
              {(Object.entries(GAME.stats) as [string, number][]).map(
                ([k, v]) => (
                  <span
                    key={k}
                    style={{
                      display: "flex",
                      gap: "4px",
                      alignItems: "baseline",
                    }}
                  >
                    <strong
                      style={{
                        fontSize: "0.9375rem",
                        fontWeight: 700,
                        color: "var(--text-primary)",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {fmt(v)}
                    </strong>
                    <span
                      style={{
                        fontSize: "0.8125rem",
                        color: "var(--text-muted)",
                      }}
                    >
                      {k}
                    </span>
                  </span>
                )
              )}
            </div>

            {/* ── Tag rows — grid ensures all tags start at the same column
                   grid-template-columns: max-content 1fr  →  label column
                   auto-sizes to the widest label ("Platforms"), so Genres
                   and Socials tags are left-aligned with Platforms tags. ── */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "max-content 1fr",
                columnGap: "16px",
                rowGap: "12px",
                marginTop: "28px",
                marginBottom: "36px",
                alignItems: "start",
              }}
            >
              {/* ── Genres + modes ── */}
              <span
                style={{
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  color: "var(--text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  userSelect: "none",
                  paddingTop: "4px",
                  whiteSpace: "nowrap",
                }}
              >
                Genres
              </span>
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {GAME.genres.map((g) => (
                  <Tag key={g}>{g}</Tag>
                ))}
                <span
                  style={{
                    color: "var(--bg-elevated)",
                    fontSize: "1rem",
                    userSelect: "none",
                    margin: "0 2px",
                  }}
                >
                  |
                </span>
                {GAME.modes.map((m) => (
                  <Tag
                    key={m}
                    bg="rgba(0,138,255,0.1)"
                    color="var(--accent-primary)"
                    border="1px solid rgba(0,138,255,0.25)"
                  >
                    {m}
                  </Tag>
                ))}
              </div>

              {/* ── Platforms ── */}
              <span
                style={{
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  color: "var(--text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  userSelect: "none",
                  paddingTop: "4px",
                  whiteSpace: "nowrap",
                }}
              >
                Platforms
              </span>
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {GAME.platforms.map((p) => (
                  <Tag
                    key={p}
                    bg="var(--bg-elevated)"
                    color="var(--text-muted)"
                  >
                    {p}
                  </Tag>
                ))}
              </div>

              {/* ── Socials ── */}
              <span
                style={{
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  color: "var(--text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  userSelect: "none",
                  paddingTop: "4px",
                  whiteSpace: "nowrap",
                }}
              >
                Socials
              </span>
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {[
                  { label: "Discord", href: GAME.links.discord },
                  { label: "Steam", href: GAME.links.steam },
                  { label: "X / Twitter", href: GAME.links.twitter },
                  { label: "Reddit", href: GAME.links.reddit },
                ].map((l) => (
                  <a
                    key={l.label}
                    href={l.href}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      padding: "4px 12px",
                      borderRadius: "6px",
                      fontSize: "0.8125rem",
                      color: "var(--text-muted)",
                      border: "1px solid var(--bg-elevated)",
                      textDecoration: "none",
                      transition:
                        "color 150ms ease, border-color 150ms ease",
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.color =
                        "var(--text-primary)";
                      (e.currentTarget as HTMLElement).style.borderColor =
                        "var(--text-muted)";
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.color =
                        "var(--text-muted)";
                      (e.currentTarget as HTMLElement).style.borderColor =
                        "var(--bg-elevated)";
                    }}
                  >
                    {l.label}
                  </a>
                ))}
              </div>
            </div>

            {/* ── Recognition — horizontal chips row ── */}
            <AchievementsPanel achievements={GAME.achievements} />
          </div>

          {/* ── RIGHT: Developer card ── */}
          <DeveloperCard developer={DEVELOPER} />
        </div>
      </div>

      {/* ── TABS ──────────────────────────────────────────── */}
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
          {(["feed", "demos", "about"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: "13px 20px",
                background: "none",
                border: "none",
                /* Fixed font-weight — no layout shift on tab switch */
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
              {tab === "feed" ? "Feed" : tab === "demos" ? "Demos" : "About"}
            </button>
          ))}
        </div>
      </div>

      {/* ── TAB CONTENT ───────────────────────────────────── */}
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
          {/* Main column */}
          <main>
            {activeTab === "feed" && (
              <FeedTab
                posts={POSTS}
                likedPosts={likedPosts}
                onLike={toggleLike}
                pollVotes={pollVotes}
                onVote={(postId, idx) =>
                  setPollVotes((p) => ({ ...p, [postId]: idx }))
                }
                onMediaClick={(url, type) => setLightbox({ url, type })}
              />
            )}
            {activeTab === "demos" && <DemosTab demos={DEMOS} />}
            {activeTab === "about" && <AboutTab game={GAME} />}
          </main>

          {/* Sidebar */}
          <aside
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              position: "sticky",
              top: `${HEADER_H + TAB_BAR_H + CONTENT_PAD}px`,
            }}
          >
            {/* Quick info */}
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
                  { k: "Status", v: GAME.status, vc: sc },
                  { k: "Modes", v: GAME.modes.join(", "), vc: undefined },
                  { k: "Engine", v: "Godot 4", vc: undefined },
                  { k: "Target", v: "Q3 2026", vc: undefined },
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
                      }}
                    >
                      {item.v}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Play demo CTA */}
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
                Free demo available now
                <br />
                <span
                  style={{ color: "var(--text-primary)", fontWeight: 500 }}
                >
                  Windows · Linux
                </span>
              </p>
              <button
                className="btn btn-primary"
                style={{ width: "100%", fontSize: "0.875rem" }}
              >
                ▶ Play Demo
              </button>
            </div>
          </aside>
        </div>
      </div>

      {/* ── LIGHTBOX ──────────────────────────────────────── */}
      <Lightbox media={lightbox} onClose={closeLightbox} />
    </div>
  );
}
