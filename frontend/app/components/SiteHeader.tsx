"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccountSwitcher from "./AccountSwitcher";
import NotificationBell from "./notification-bell";

const navLinkStyle = {
  color: "var(--text-muted)",
  textDecoration: "none",
  fontSize: "0.875rem",
  fontWeight: 500,
} as const;

export default function SiteHeader() {
  const [devOpen, setDevOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [devUsername, setDevUsername] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const signedIn = !!currentUserId;
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const signedInAs = localStorage.getItem("currentUserId");
    setDevUsername(localStorage.getItem("developer_username"));
    setCurrentUserId(signedInAs);

    // Every tab shares localStorage, so switching account in another tab
    // changes who this tab's pages and API calls act as. Reload (as a switch
    // in this tab does) so the header and the page never show two accounts.
    function onStorage(e: StorageEvent) {
      if (e.storageArea !== localStorage) return;
      if (e.key !== null && e.key !== "currentUserId") return;
      if (localStorage.getItem("currentUserId") !== signedInAs) window.location.reload();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function handleSearchSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    router.push(`/search?q=${encodeURIComponent(q)}`);
    inputRef.current?.blur();
  }

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        width: "100%",
        height: "57px",
        display: "flex",
        alignItems: "center",
        paddingLeft: "24px",
        paddingRight: "24px",
        backgroundColor: "var(--bg-secondary)",
        borderBottom: "1px solid var(--bg-elevated)",
        gap: "24px",
      }}
    >
      <Link
        href="/"
        style={{
          color: "var(--text-primary)",
          textDecoration: "none",
          fontSize: "1.22rem",
          fontWeight: 700,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          fontFamily: "var(--font-geist-mono), monospace",
        }}
      >
        Ludera
      </Link>

      <nav style={{ display: "flex", alignItems: "center", gap: "16px" }}>
        <Link href="/feed" style={navLinkStyle}>
          Feed
        </Link>
        {devUsername && (
          <Link href={`/dev/${devUsername}`} style={navLinkStyle}>
            My Profile
          </Link>
        )}
        {signedIn && (
          <Link href="/settings/profile" style={navLinkStyle}>
            Edit Profile
          </Link>
        )}

        {/* Developer dropdown */}
        <div
          style={{ position: "relative" }}
          onMouseEnter={() => setDevOpen(true)}
          onMouseLeave={() => setDevOpen(false)}
        >
          <button
            style={{
              ...navLinkStyle,
              background: "none",
              border: "none",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "4px",
              padding: 0,
            }}
          >
            Developer
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              style={{
                transform: devOpen ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 150ms ease",
              }}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {devOpen && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                paddingTop: "8px",
              }}
            >
            <div
              style={{
                backgroundColor: "var(--bg-elevated)",
                border: "1px solid var(--bg-secondary)",
                borderRadius: "8px",
                padding: "8px 0",
                minWidth: "200px",
                boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
              }}
            >
              <Link
                href="/dev/create"
                style={{
                  display: "block",
                  padding: "8px 16px",
                  fontSize: "0.85rem",
                  color: "var(--text-primary)",
                  textDecoration: "none",
                }}
              >
                Create Profile
                <span
                  style={{
                    display: "block",
                    fontSize: "0.75rem",
                    color: "var(--text-muted)",
                    marginTop: "2px",
                  }}
                >
                  Sign up as a developer
                </span>
              </Link>
              <Link
                href="/developer/games/create"
                style={{
                  display: "block",
                  padding: "8px 16px",
                  fontSize: "0.85rem",
                  color: "var(--text-primary)",
                  textDecoration: "none",
                }}
              >
                Create Game
                <span
                  style={{
                    display: "block",
                    fontSize: "0.75rem",
                    color: "var(--text-muted)",
                    marginTop: "2px",
                  }}
                >
                  Register a new game
                </span>
              </Link>
              <Link
                href="/developer/clips"
                style={{
                  display: "block",
                  padding: "8px 16px",
                  fontSize: "0.85rem",
                  color: "var(--text-primary)",
                  textDecoration: "none",
                }}
              >
                Upload Clips
                <span
                  style={{
                    display: "block",
                    fontSize: "0.75rem",
                    color: "var(--text-muted)",
                    marginTop: "2px",
                  }}
                >
                  Upload MP4 gameplay clips
                </span>
              </Link>
              <Link
                href="/developer/posts"
                style={{
                  display: "block",
                  padding: "8px 16px",
                  fontSize: "0.85rem",
                  color: "var(--text-primary)",
                  textDecoration: "none",
                }}
              >
                Write Posts
                <span
                  style={{
                    display: "block",
                    fontSize: "0.75rem",
                    color: "var(--text-muted)",
                    marginTop: "2px",
                  }}
                >
                  Share studio updates in the feed
                </span>
              </Link>
            </div>
            </div>
          )}
        </div>
      </nav>

      <form
        onSubmit={handleSearchSubmit}
        style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "8px" }}
      >
        <div style={{ position: "relative" }}>
          <input
            ref={inputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search games…"
            style={{
              width: "220px",
              padding: "6px 12px 6px 32px",
              fontSize: "0.85rem",
              borderRadius: "8px",
              background: "var(--bg-elevated)",
              border: "1px solid var(--bg-elevated)",
              color: "var(--text-primary)",
              transition: "border-color 150ms ease, width 150ms ease",
            }}
          />
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            style={{
              position: "absolute",
              left: "10px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--text-muted)",
              pointerEvents: "none",
            }}
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>
        <button type="submit" className="btn btn-secondary btn-sm">
          Search
        </button>
      </form>

      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        {currentUserId && <NotificationBell key={currentUserId} userId={currentUserId} />}
        <AccountSwitcher />
        <Link href="/admin/moderation" className="btn btn-secondary btn-sm">
          Admin
        </Link>
      </div>
    </header>
  );
}
