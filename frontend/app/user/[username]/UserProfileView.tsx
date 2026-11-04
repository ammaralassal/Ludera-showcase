"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import FollowButton from "../../components/follow-button";
import ProfileAvatar from "../../components/profile-avatar";
import type { UserProfile, DeveloperProfile } from "../../../lib/usersApi";
import type { FollowersCount } from "../../../lib/followsApi";
import type { Game } from "../../../lib/gamesApi";
import type { PublicProfile } from "../../../lib/userProfilesApi";
import {
  getProfileTheme,
  profileThemeStyle,
} from "../../../lib/profileThemes";
import { loadProfilePageData, type ProfilePageData } from "./loadProfilePageData";
import DeveloperPosts from "../../components/developer-posts";
import { getSessionUser } from "../../../lib/auth";

const PROFILE_TABS = [
  { id: "games", label: "Games" },
  { id: "posts", label: "Posts" },
] as const;
type ProfileTabId = (typeof PROFILE_TABS)[number]["id"];

// ─────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────

const HEADER_H = 57;

// Social links derived from developer profile fields
const SOCIAL_META: {
  key: keyof Pick<DeveloperProfile, "steam_url" | "itch_url" | "twitter_url">;
  label: string;
}[] = [
  { key: "steam_url", label: "Steam" },
  { key: "itch_url", label: "itch.io" },
  { key: "twitter_url", label: "X / Twitter" },
];

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function fmtJoinDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function gameStatusColor(s: string): string {
  if (s === "released") return "#4CAF50";
  if (s === "early_access") return "#FFB400";
  return "#008AFF";
}

function gameStatusLabel(s: string): string {
  if (s === "released") return "Released";
  if (s === "early_access") return "Early Access";
  return "In Development";
}

// ─────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────

function SocialsRow({ profile }: { profile: DeveloperProfile }) {
  const available = SOCIAL_META.filter((s) => profile[s.key] != null);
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
          href={profile[key]!}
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

function GamesTab({ games }: { games: Game[] }) {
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
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: "20px",
      }}
    >
      {games.map((game) => {
        const sc = gameStatusColor(game.status);
        const statusLabel = gameStatusLabel(game.status);
        return (
          <Link
            key={game.game_id}
            href={`/game/${game.game_id}`}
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
              {/* Cover gradient fallback — no cover_url in game schema yet */}
              <div
                style={{
                  aspectRatio: "16 / 7",
                  overflow: "hidden",
                  backgroundColor: "var(--bg-elevated)",
                }}
              >
                <div
                  aria-hidden="true"
                  style={{
                    width: "100%",
                    height: "100%",
                    background:
                      "linear-gradient(135deg, var(--bg-elevated), var(--bg-primary))",
                  }}
                />
              </div>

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
                    {statusLabel}
                  </span>
                </div>

                {game.description && (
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
                    {game.description}
                  </p>
                )}

                <span
                  style={{
                    padding: "2px 8px",
                    borderRadius: "5px",
                    fontSize: "0.6875rem",
                    fontWeight: 500,
                    backgroundColor: "var(--bg-elevated)",
                    color: "var(--text-muted)",
                  }}
                >
                  {game.platform}
                </span>
              </div>
            </article>
          </Link>
        );
      })}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div style={{ backgroundColor: "var(--bg-primary)", minHeight: "100vh" }}>
      <div
        style={{
          height: "220px",
          width: "100%",
          backgroundColor: "var(--bg-secondary)",
        }}
      />
      <div
        style={{
          maxWidth: "1100px",
          margin: "0 auto",
          padding: "32px 24px 0",
        }}
      >
        <div style={{ display: "flex", gap: "20px", alignItems: "center" }}>
          <div
            style={{
              width: "96px",
              height: "96px",
              borderRadius: "50%",
              backgroundColor: "var(--bg-elevated)",
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1 }}>
            <div
              style={{
                width: "200px",
                height: "24px",
                borderRadius: "6px",
                backgroundColor: "var(--bg-elevated)",
                marginBottom: "8px",
              }}
            />
            <div
              style={{
                width: "120px",
                height: "16px",
                borderRadius: "6px",
                backgroundColor: "var(--bg-elevated)",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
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
      <h2
        style={{
          margin: 0,
          fontSize: "1.25rem",
          fontWeight: 700,
          color: "var(--text-primary)",
        }}
      >
        {message}
      </h2>
      <Link href="/" className="btn btn-primary" style={{ marginTop: "8px" }}>
        Go home
      </Link>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────

export type UserProfileViewProps = {
  username: string;
  /**
   * Server-fetched data. When present the page renders fully themed on first
   * paint (no flash of the default layout). null means the server couldn't
   * reach the API, so the client fetches instead.
   */
  initial: ProfilePageData | "not_found" | null;
};

export default function UserProfileView({
  username,
  initial,
}: UserProfileViewProps) {
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    setCurrentUserId(getSessionUser()?.user_id ?? null);
  }, []);

  const initialData = initial && initial !== "not_found" ? initial : null;

  const [user, setUser] = useState<UserProfile | null>(
    initialData?.user ?? null
  );
  const [profile, setProfile] = useState<PublicProfile | null>(
    initialData?.profile ?? null
  );
  const [devProfile, setDevProfile] = useState<DeveloperProfile | null>(
    initialData?.devProfile ?? null
  );
  const [followCounts, setFollowCounts] = useState<FollowersCount>(
    initialData?.followCounts ?? { followers_count: 0, following_count: 0 }
  );
  const [games, setGames] = useState<Game[]>(initialData?.games ?? []);
  const [activeTab, setActiveTab] = useState<ProfileTabId>("games");
  const [loading, setLoading] = useState(initial === null);
  const [error, setError] = useState<string | null>(
    initial === "not_found" ? "User not found" : null
  );

  // Client-side fallback only — the server normally provides `initial`.
  useEffect(() => {
    if (initial !== null || !username) return;

    let cancelled = false;
    loadProfilePageData(username)
      .then((data) => {
        if (cancelled) return;
        if (data === "not_found") {
          setError("User not found");
          return;
        }
        setUser(data.user);
        setProfile(data.profile);
        setDevProfile(data.devProfile);
        setFollowCounts(data.followCounts);
        setGames(data.games);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load profile. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initial, username]);

  if (loading) return <LoadingSkeleton />;
  if (error || !user || !profile)
    return <ErrorState message={error ?? "User not found"} />;

  const isDeveloper = devProfile !== null;
  const isOwnProfile = currentUserId === user.user_id;
  const theme = getProfileTheme(profile.theme);
  const displayName = profile.display_name;
  const avatarUrl = profile.avatar_url;
  const bannerUrl = profile.banner_url;
  const bio = profile.bio;

  return (
    <div
      data-profile-theme={theme.id}
      style={{
        ...profileThemeStyle(theme),
        backgroundColor: "var(--bg-primary)",
        minHeight: "100vh",
      }}
    >
      {/* ── Cover ─────────────────────────────────────────── */}
      <div
        style={{
          height: "220px",
          width: "100%",
          overflow: "hidden",
          background: theme.bannerFallback,
        }}
      >
        {bannerUrl && (
          <img
            src={bannerUrl}
            alt=""
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
            onError={(e) => {
              // Broken link: let the theme's fallback gradient show through.
              e.currentTarget.style.display = "none";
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
              <ProfileAvatar
                src={avatarUrl}
                name={displayName}
                radius={theme.avatarRadius}
                ring={theme.avatarRing}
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
                      {displayName}
                    </h1>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        padding: "3px 10px",
                        borderRadius: "6px",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        backgroundColor: isDeveloper
                          ? "#008AFF1a"
                          : "#4CAF501a",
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
                    @{user.username}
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
                  {isOwnProfile && (
                    <Link
                      href="/settings/profile"
                      className="btn btn-secondary btn-sm"
                      style={{ minHeight: "44px", color: "var(--text-primary)" }}
                    >
                      Edit profile
                    </Link>
                  )}
                  <FollowButton
                    userId={user.user_id}
                    currentUserId={currentUserId}
                    onFollowChange={(isFollowing) => {
                      setFollowCounts((prev) => ({
                        ...prev,
                        followers_count: isFollowing
                          ? prev.followers_count + 1
                          : Math.max(0, prev.followers_count - 1),
                      }));
                    }}
                  />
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
            {bio ? (
              <p
                style={{
                  margin: "20px 0 0",
                  fontSize: "0.9375rem",
                  lineHeight: 1.65,
                  color: "var(--text-primary)",
                  maxWidth: "580px",
                  whiteSpace: "pre-line",
                  overflowWrap: "anywhere",
                }}
              >
                {bio}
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
              {[
                { label: "followers", value: followCounts.followers_count },
                { label: "following", value: followCounts.following_count },
              ].map(({ label, value }) => (
                <span
                  key={label}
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
                    {fmt(value)}
                  </strong>
                  <span
                    style={{
                      fontSize: "0.8125rem",
                      color: "var(--text-muted)",
                    }}
                  >
                    {label}
                  </span>
                </span>
              ))}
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
                { label: "Member since", value: fmtJoinDate(user.created_at) },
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

      {/* ── Social links (developers only, non-null entries) ── */}
      {devProfile && <SocialsRow profile={devProfile} />}

      {/* ── Games tab (developers only) ───────────────────── */}
      {isDeveloper && (
        <>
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
              role="tablist"
              aria-label="Profile sections"
              style={{
                maxWidth: "1100px",
                margin: "0 auto",
                padding: "0 24px",
                display: "flex",
              }}
            >
              {PROFILE_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`profile-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={`profile-panel-${tab.id}`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => {
                      // Arrow keys move between tabs (WAI-ARIA tabs pattern).
                      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                      e.preventDefault();
                      const i = PROFILE_TABS.findIndex((t) => t.id === tab.id);
                      const step = e.key === "ArrowRight" ? 1 : -1;
                      const next = PROFILE_TABS[(i + step + PROFILE_TABS.length) % PROFILE_TABS.length];
                      setActiveTab(next.id);
                      document.getElementById(`profile-tab-${next.id}`)?.focus();
                    }}
                    style={{
                      padding: "13px 20px",
                      fontWeight: 500,
                      background: "none",
                      border: "none",
                      borderBottom: `2px solid ${selected ? "var(--accent-primary)" : "transparent"}`,
                      color: selected ? "var(--text-primary)" : "var(--text-muted)",
                      fontSize: "0.875rem",
                      cursor: "pointer",
                      userSelect: "none",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            id={`profile-panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`profile-tab-${activeTab}`}
            style={{
              maxWidth: "1100px",
              margin: "0 auto",
              padding: "28px 24px 64px",
            }}
          >
            {activeTab === "games" ? (
              <GamesTab games={games} />
            ) : (
              <DeveloperPosts developerId={user.user_id} isOwner={isOwnProfile} />
            )}
          </div>
        </>
      )}

      {!isDeveloper && <div style={{ height: "64px" }} />}
    </div>
  );
}
