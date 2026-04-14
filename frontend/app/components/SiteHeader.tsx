"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

const navLinkStyle = {
  color: "var(--text-muted)",
  textDecoration: "none",
  fontSize: "0.875rem",
  fontWeight: 500,
} as const;

export default function SiteHeader() {
  const [devOpen, setDevOpen] = useState(false);
  const [devUsername, setDevUsername] = useState<string | null>(null);

  useEffect(() => {
    setDevUsername(localStorage.getItem("developer_username"));
  }, []);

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
        <Link href="/game/test" style={navLinkStyle}>
          Game Demo
        </Link>
        {devUsername && (
          <Link href={`/dev/${devUsername}`} style={navLinkStyle}>
            My Profile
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
            </div>
            </div>
          )}
        </div>
      </nav>

      <div style={{ marginLeft: "auto" }}>
        <Link href="/admin/moderation" className="btn btn-secondary btn-sm">
          Admin
        </Link>
      </div>
    </header>
  );
}
