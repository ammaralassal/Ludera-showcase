"use client";

import { useState, Fragment } from "react";
import Link from "next/link";

// ─────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────

type UserRole = "player" | "developer";

type UserGame = {
  id: string;
  title: string;
  shortDescription: string;
  coverUrl: string | null;
  status: string;
  genres: string[];
  pageUrl: string;
};

// ─────────────────────────────────────────────────────────
// Mock data
// ─────────────────────────────────────────────────────────

const USER = {
  username: "NightOwl Studio",
  handle: "@nightowl",
  avatarUrl:
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&h=200&fit=crop&crop=faces",
  coverUrl: null as string | null, // null → branded gradient fallback
  bio: "Indie studio of 3. We craft dark, story-driven experiences with tight mechanics and worlds that linger long after the credits roll.",
  joinDate: "February 2024",
  role: "developer" as UserRole,
  location: "Remote",
  stats: { followers: 4200, following: 83 },
  // Only non-null entries are rendered as social tags
  socials: {
    tiktok: "https://tiktok.com/@nightowl",
    steam: "https://store.steampowered.com/developer/nightowl",
    youtube: "https://youtube.com/@nightowl",
    instagram: null,
    facebook: null,
    reddit: "https://reddit.com/u/nightowl",
    twitter: "https://x.com/nightowl",
  },
};

const USER_GAMES: UserGame[] = [
  {
    id: "test",
    title: "Hollow Siege",
    shortDescription:
      "A dark metroidvania set in a dying empire. Every choice echoes through stone.",
    coverUrl:
      "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&h=300&fit=crop&q=80",
    status: "In Development",
    genres: ["Metroidvania", "Action-RPG"],
    pageUrl: "/game/test",
  },
  {
    id: "riftborn",
    title: "Riftborn",
    shortDescription:
      "A puzzle platformer about stitching torn dimensions. Short, sharp, and surprising.",
    coverUrl:
      "https://images.unsplash.com/photo-1511512578047-dfb367046420?w=600&h=300&fit=crop&q=80",
    status: "Released",
    genres: ["Puzzle", "Platformer"],
    pageUrl: "#",
  },
];

// All supported social platforms — order controls display order
const SOCIAL_META: { key: keyof typeof USER.socials; label: string }[] = [
  { key: "tiktok", label: "TikTok" },
  { key: "steam", label: "Steam" },
  { key: "youtube", label: "YouTube" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "reddit", label: "Reddit" },
  { key: "twitter", label: "X / Twitter" },
];

// Simulated auth — swap for real session in production
const IS_AUTHENTICATED = true;

// Header height — keep in sync with SiteHeader.tsx
const HEADER_H = 57;

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function gameStatusColor(s: string): string {
  if (s === "Released") return "#4CAF50";
  if (s === "Early Access") return "#FFB400";
  return "#008AFF";
}

// ─────────────────────────────────────────────────────────
// Auth gate
// ─────────────────────────────────────────────────────────

function AuthGate() {
  return (
    <div
      style={{
        minHeight: "60vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "16px",
        padding: "48px 24px",
        textAlign: "center",
      }}
    >
      <span style={{ fontSize: "2rem", lineHeight: 1, userSelect: "none" }}>
        🔒
      </span>
      <h2
        style={{
          margin: 0,
          fontSize: "1.25rem",
          fontWeight: 700,
          color: "var(--text-primary)",
        }}
      >
        Sign in to view profiles
      </h2>
      <p
        style={{
          margin: 0,
          fontSize: "0.9rem",
          color: "var(--text-muted)",
          maxWidth: "340px",
          lineHeight: 1.6,
        }}
      >
        User profiles are only available to signed-in users.
      </p>
      <Link href="/" className="btn btn-primary" style={{ marginTop: "8px" }}>
        Go home
      </Link>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Social links row
// Only renders tags where the link is non-null — missing ones are skipped.
// ─────────────────────────────────────────────────────────

function SocialsRow({ socials }: { socials: typeof USER.socials }) {
  const available = SOCIAL_META.filter((s) => socials[s.key] != null);
  if (available.length === 0) return null;

  return (
    <div
      style={{
        maxWidth: "1100px",
        margin: "0 auto",
        padding: "28px 24px 0",
        display: "flex",
        gap: "8px",
        flexWrap: "wrap",
        alignItems: "center",
      }}
    >
      {available.map(({ key, label }) => (
        <a
          key={key}
          href={socials[key]!}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: "5px 12px",
            borderRadius: "6px",
            fontSize: "0.8125rem",
            color: "var(--text-muted)",
            border: "1px solid var(--bg-elevated)",
            textDecoration: "none",
            transition: "color 150ms ease, border-color 150ms ease",
          }}
          onMouseEnter={(e) => {
            const el = e.currentTarget as HTMLElement;
            el.style.color = "var(--text-primary)";
            el.style.borderColor = "var(--text-muted)";
          }}
          onMouseLeave={(e) => {
            const el = e.currentTarget as HTMLElement;
            el.style.color = "var(--text-muted)";
            el.style.borderColor = "var(--bg-elevated)";
          }}
        >
          {label}
        </a>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Games tab content
// ─────────────────────────────────────────────────────────

function GamesTab({ games }: { games: UserGame[] }) {
  if (games.length === 0) {
    return (
      <div
        style={{
          padding: "48px 0",
          textAlign: "center",
          color: "var(--text-muted)",
          fontSize: "0.9rem",
        }}
      >
        No games uploaded yet.
      </div>
    );
  }

  return (
    <div
      style={{
        display: "grid",
        /* 3 equal columns — auto-fill up to 3, then wraps to next row */
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: "20px",
      }}
    >
      {games.map((game) => {
        const sc = gameStatusColor(game.status);
        return (
          <Link
            key={game.id}
            href={game.pageUrl}
            style={{ textDecoration: "none", display: "block" }}
          >
            <article
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderRadius: "12px",
                border: "1px solid var(--bg-elevated)",
                overflow: "hidden",
                transition: "border-color 150ms ease",
                cursor: "pointer",
                height: "100%",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor =
                  "var(--text-muted)";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor =
                  "var(--bg-elevated)";
              }}
            >
              {/* Cover image or gradient fallback */}
              <div
                style={{
                  aspectRatio: "16 / 7",
                  overflow: "hidden",
                  backgroundColor: "var(--bg-elevated)",
                }}
              >
                {game.coverUrl ? (
                  <img
                    src={game.coverUrl}
                    alt={game.title}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      display: "block",
                      transition: "transform 300ms ease",
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLImageElement).style.transform =
                        "scale(1.04)";
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLImageElement).style.transform =
                        "scale(1)";
                    }}
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    style={{
                      width: "100%",
                      height: "100%",
                      background:
                        "linear-gradient(135deg, var(--bg-elevated), var(--bg-primary))",
                    }}
                  />
                )}
              </div>

              {/* Card body */}
              <div style={{ padding: "14px 16px 16px" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginBottom: "6px",
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.9375rem",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                    }}
                  >
                    {game.title}
                  </span>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      padding: "2px 8px",
                      borderRadius: "5px",
                      fontSize: "0.6875rem",
                      fontWeight: 600,
                      backgroundColor: `${sc}1a`,
                      color: sc,
                      border: `1px solid ${sc}44`,
                      whiteSpace: "nowrap",
                      flexShrink: 0,
                    }}
                  >
                    {game.status}
                  </span>
                </div>

                {/* Description — 2-line clamp */}
                <p
                  style={
                    {
                      margin: "0 0 10px",
                      fontSize: "0.8125rem",
                      color: "var(--text-muted)",
                      lineHeight: 1.5,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    } as React.CSSProperties
                  }
                >
                  {game.shortDescription}
                </p>

                {/* Genre chips */}
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  {game.genres.map((g) => (
                    <span
                      key={g}
                      style={{
                        padding: "2px 8px",
                        borderRadius: "5px",
                        fontSize: "0.6875rem",
                        fontWeight: 500,
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </div>
            </article>
          </Link>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────

export default function UserProfilePage() {
  const [following, setFollowing] = useState(false);

  if (!IS_AUTHENTICATED) {
    return <AuthGate />;
  }

  const isDeveloper = USER.role === "developer";

  return (
    <div style={{ backgroundColor: "var(--bg-primary)", minHeight: "100vh" }}>
      {/* ── Cover ─────────────────────────────────────────── */}
      <div
        style={{
          height: "220px",
          width: "100%",
          overflow: "hidden",
          backgroundColor: "var(--bg-secondary)",
        }}
      >
        {USER.coverUrl ? (
          <img
            src={USER.coverUrl}
            alt="Profile cover"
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
              background:
                "linear-gradient(135deg, #1a1520 0%, #211D1D 45%, #1c2233 100%)",
            }}
          />
        )}
      </div>

      {/* ── Profile info ──────────────────────────────────── */}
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
          {/* LEFT: avatar → name/role → bio → stats */}
          <div>
            <div
              style={{
                display: "flex",
                gap: "20px",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <img
                src={USER.avatarUrl}
                alt={USER.username}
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
                {/* Name + role badge */}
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
                      {USER.username}
                    </h1>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        padding: "3px 10px",
                        borderRadius: "6px",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        backgroundColor: isDeveloper ? "#008AFF1a" : "#4CAF501a",
                        color: isDeveloper ? "#008AFF" : "#4CAF50",
                        border: isDeveloper
                          ? "1px solid #008AFF44"
                          : "1px solid #4CAF5044",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {isDeveloper ? "Developer" : "Player"}
                    </span>
                  </div>
                  <p
                    style={{
                      margin: "3px 0 0",
                      fontSize: "0.8125rem",
                      color: "var(--text-muted)",
                    }}
                  >
                    {USER.handle}
                  </p>
                </div>

                {/* CTAs */}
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
                      minHeight: "44px",
                    }}
                  >
                    {following ? "Following" : "+ Follow"}
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    aria-label="Share profile"
                    style={{ padding: "9px 14px", minHeight: "44px" }}
                  >
                    ↗
                  </button>
                </div>
              </div>
            </div>

            {/* Bio */}
            {USER.bio ? (
              <p
                style={{
                  margin: "20px 0 0",
                  fontSize: "0.9375rem",
                  lineHeight: 1.65,
                  color: "var(--text-primary)",
                  maxWidth: "580px",
                }}
              >
                {USER.bio}
              </p>
            ) : (
              <p
                style={{
                  margin: "16px 0 0",
                  fontSize: "0.875rem",
                  color: "var(--text-muted)",
                  fontStyle: "italic",
                }}
              >
                No bio yet.
              </p>
            )}

            {/* Stats */}
            <div
              style={{
                display: "flex",
                gap: "28px",
                marginTop: "20px",
                flexWrap: "wrap",
              }}
            >
              {(Object.entries(USER.stats) as [string, number][]).map(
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
          </div>

          {/* RIGHT: Profile info card */}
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
              Profile
            </h3>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              {[
                { label: "Role", value: isDeveloper ? "Developer" : "Player" },
                { label: "Member since", value: USER.joinDate },
                ...(USER.location
                  ? [{ label: "Location", value: USER.location }]
                  : []),
              ].map(({ label, value }) => (
                <div key={label}>
                  <div
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--text-muted)",
                      marginBottom: "2px",
                    }}
                  >
                    {label}
                  </div>
                  <div
                    style={{
                      fontSize: "0.875rem",
                      color: "var(--text-primary)",
                      fontWeight: 500,
                    }}
                  >
                    {value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Social links (only available ones rendered) ────── */}
      <SocialsRow socials={USER.socials} />

      {/* ── Games tab (developers only) ───────────────────── */}
      {isDeveloper && (
        <>
          {/* Sticky tab bar */}
          <div
            style={{
              borderBottom: "1px solid var(--bg-elevated)",
              position: "sticky",
              top: `${HEADER_H}px`,
              zIndex: 30,
              backgroundColor: "var(--bg-primary)",
              marginTop: "28px",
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
              {/* Single "Games" tab — active indicator always shown */}
              <div
                style={{
                  padding: "13px 20px",
                  fontWeight: 500,
                  borderBottom: "2px solid var(--accent-primary)",
                  color: "var(--text-primary)",
                  fontSize: "0.875rem",
                  userSelect: "none",
                }}
              >
                Games
              </div>
            </div>
          </div>

          {/* Tab content */}
          <div
            style={{
              maxWidth: "1100px",
              margin: "0 auto",
              padding: "28px 24px 64px",
            }}
          >
            <GamesTab games={USER_GAMES} />
          </div>
        </>
      )}

      {/* Player — bottom padding so page doesn't feel cut off */}
      {!isDeveloper && <div style={{ height: "64px" }} />}
    </div>
  );
}
