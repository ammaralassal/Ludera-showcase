"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  getPendingGames,
  getPendingClips,
  approveGame,
  rejectGame,
  approveClip,
  rejectClip,
  type PendingGame,
  type PendingClip,
} from "../../../lib/adminApi";

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatFileSize(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function formatDuration(seconds: number | null): string {
  if (seconds == null) return "Unknown";
  return seconds.toFixed(1) + "s";
}

// ── Game Card ─────────────────────────────────────────────────────────────────

function GameCard({
  game,
  adminId,
  onRemove,
}: {
  game: PendingGame;
  adminId: string;
  onRemove: (gameId: string) => void;
}) {
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  async function handleApprove() {
    if (!confirm(`Approve '${game.title}'?`)) return;
    setBusy(true);
    try {
      await approveGame(game.game_id, adminId);
      setSuccessMsg("Approved!");
      setTimeout(() => onRemove(game.game_id), 800);
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Failed to approve game");
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!rejectReason.trim()) return;
    setBusy(true);
    try {
      await rejectGame(game.game_id, adminId, rejectReason.trim());
      setSuccessMsg("Rejected.");
      setTimeout(() => onRemove(game.game_id), 800);
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Failed to reject game");
      setBusy(false);
    }
  }

  if (successMsg) {
    return (
      <div
        className="card"
        style={{ border: "1px solid var(--bg-elevated)", opacity: 0.6 }}
      >
        <p style={{ color: "var(--text-muted)", textAlign: "center" }}>
          {successMsg}
        </p>
      </div>
    );
  }

  return (
    <div className="card" style={{ border: "1px solid var(--bg-elevated)" }}>
      {/* Header row */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: 12,
          gap: 12,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ marginBottom: 4 }}>{game.title}</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
            @{game.developer_username}
            {game.studio_name ? ` — ${game.studio_name}` : ""}
          </p>
        </div>
        <span
          style={{
            background: "var(--bg-elevated)",
            color: "var(--text-muted)",
            fontSize: "0.75rem",
            padding: "4px 10px",
            borderRadius: 6,
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          {game.platform}
        </span>
      </div>

      {/* Description */}
      {game.description && (
        <p
          style={{
            color: "var(--text-muted)",
            fontSize: "0.875rem",
            marginBottom: 12,
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {game.description}
        </p>
      )}

      {/* Demo URL */}
      {game.demo_url && (
        <p style={{ fontSize: "0.875rem", marginBottom: 12 }}>
          <span style={{ color: "var(--text-muted)" }}>Demo: </span>
          <a
            href={game.demo_url}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--accent-primary)" }}
          >
            {game.demo_url}
          </a>
        </p>
      )}

      {/* Date */}
      <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", marginBottom: 16 }}>
        Submitted {formatDate(game.created_at)}
      </p>

      {/* Actions */}
      {!showRejectForm ? (
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn btn-sm"
            onClick={handleApprove}
            disabled={busy}
            style={{
              background: "#16a34a",
              color: "white",
              opacity: busy ? 0.6 : 1,
            }}
          >
            Approve
          </button>
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => setShowRejectForm(true)}
            disabled={busy}
            style={{
              background: "#7f1d1d",
              color: "#fca5a5",
              opacity: busy ? 0.6 : 1,
            }}
          >
            Reject
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label htmlFor={`reject-reason-game-${game.game_id}`}>
            Rejection reason (required)
          </label>
          <textarea
            id={`reject-reason-game-${game.game_id}`}
            rows={3}
            placeholder="Explain why this game is being rejected..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            disabled={busy}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button
              className="btn btn-sm"
              onClick={handleReject}
              disabled={busy || !rejectReason.trim()}
              style={{
                background: "#7f1d1d",
                color: "#fca5a5",
                opacity: busy || !rejectReason.trim() ? 0.5 : 1,
              }}
            >
              Confirm Reject
            </button>
            <button
              className="btn btn-sm btn-secondary"
              onClick={() => {
                setShowRejectForm(false);
                setRejectReason("");
              }}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Clip Card ─────────────────────────────────────────────────────────────────

function ClipCard({
  clip,
  adminId,
  onRemove,
}: {
  clip: PendingClip;
  adminId: string;
  onRemove: (clipId: string) => void;
}) {
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  async function handleApprove() {
    if (!confirm(`Approve clip '${clip.title}'?`)) return;
    setBusy(true);
    try {
      await approveClip(clip.clip_id, adminId);
      setSuccessMsg("Approved!");
      setTimeout(() => onRemove(clip.clip_id), 800);
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Failed to approve clip");
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!rejectReason.trim()) return;
    setBusy(true);
    try {
      await rejectClip(clip.clip_id, adminId, rejectReason.trim());
      setSuccessMsg("Rejected.");
      setTimeout(() => onRemove(clip.clip_id), 800);
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Failed to reject clip");
      setBusy(false);
    }
  }

  if (successMsg) {
    return (
      <div
        className="card"
        style={{ border: "1px solid var(--bg-elevated)", opacity: 0.6 }}
      >
        <p style={{ color: "var(--text-muted)", textAlign: "center" }}>
          {successMsg}
        </p>
      </div>
    );
  }

  return (
    <div className="card" style={{ border: "1px solid var(--bg-elevated)" }}>
      {/* Header */}
      <div style={{ marginBottom: 12 }}>
        <h3 style={{ marginBottom: 4 }}>{clip.title}</h3>
        <p style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
          {clip.game_title} &mdash; @{clip.developer_username}
        </p>
      </div>

      {/* Video preview */}
      <video
        src={clip.playback_url}
        controls
        muted
        style={{
          maxHeight: 200,
          width: "100%",
          borderRadius: 8,
          background: "black",
          display: "block",
          marginBottom: 12,
        }}
      />

      {/* File info */}
      <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", marginBottom: 4 }}>
        {formatFileSize(clip.file_size_bytes)} &middot; {formatDuration(clip.duration_seconds)}
      </p>
      <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", marginBottom: 16 }}>
        Uploaded {formatDate(clip.uploaded_at)}
      </p>

      {/* Actions */}
      {!showRejectForm ? (
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn btn-sm"
            onClick={handleApprove}
            disabled={busy}
            style={{
              background: "#16a34a",
              color: "white",
              opacity: busy ? 0.6 : 1,
            }}
          >
            Approve
          </button>
          <button
            className="btn btn-sm"
            onClick={() => setShowRejectForm(true)}
            disabled={busy}
            style={{
              background: "#7f1d1d",
              color: "#fca5a5",
              opacity: busy ? 0.6 : 1,
            }}
          >
            Reject
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label htmlFor={`reject-reason-clip-${clip.clip_id}`}>
            Rejection reason (required)
          </label>
          <textarea
            id={`reject-reason-clip-${clip.clip_id}`}
            rows={3}
            placeholder="Explain why this clip is being rejected..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            disabled={busy}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button
              className="btn btn-sm"
              onClick={handleReject}
              disabled={busy || !rejectReason.trim()}
              style={{
                background: "#7f1d1d",
                color: "#fca5a5",
                opacity: busy || !rejectReason.trim() ? 0.5 : 1,
              }}
            >
              Confirm Reject
            </button>
            <button
              className="btn btn-sm btn-secondary"
              onClick={() => {
                setShowRejectForm(false);
                setRejectReason("");
              }}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ModerationPage() {
  const [adminId, setAdminId] = useState<string | null>(null);
  const [adminInput, setAdminInput] = useState("");

  const [games, setGames] = useState<PendingGame[]>([]);
  const [clips, setClips] = useState<PendingClip[]>([]);
  const [activeTab, setActiveTab] = useState<"games" | "clips">("games");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Read admin ID from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem("adminUserId");
    if (stored && stored.trim()) {
      setAdminId(stored.trim());
    }
  }, []);

  // Fetch data whenever adminId changes (and is truthy)
  useEffect(() => {
    if (!adminId) return;

    setLoading(true);
    setError("");

    Promise.all([getPendingGames(adminId), getPendingClips(adminId)])
      .then(([g, c]) => {
        setGames(g);
        setClips(c);
      })
      .catch((err) => {
        console.error(err);
        setError(err instanceof Error ? err.message : "Failed to load moderation data");
      })
      .finally(() => setLoading(false));
  }, [adminId]);

  function handleAdminLogin() {
    const trimmed = adminInput.trim();
    if (!trimmed) return;
    localStorage.setItem("adminUserId", trimmed);
    setAdminId(trimmed);
  }

  function removeGame(gameId: string) {
    setGames((prev) => prev.filter((g) => g.game_id !== gameId));
  }

  function removeClip(clipId: string) {
    setClips((prev) => prev.filter((c) => c.clip_id !== clipId));
  }

  // ── Auth gate ──
  if (!adminId) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-6"
        style={{ background: "var(--bg-primary)", padding: 24 }}
      >
        <div style={{ textAlign: "center", marginBottom: 8 }}>
          <h2 style={{ marginBottom: 8 }}>Admin access required</h2>
          <p style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
            Enter your admin UUID to continue
          </p>
        </div>
        <div style={{ width: "100%", maxWidth: 400, display: "flex", flexDirection: "column", gap: 12 }}>
          <input
            type="text"
            placeholder="Admin UUID"
            value={adminInput}
            onChange={(e) => setAdminInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAdminLogin()}
          />
          <button
            className="btn btn-primary"
            onClick={handleAdminLogin}
            disabled={!adminInput.trim()}
          >
            Login as Admin
          </button>
        </div>
        <Link href="/" className="btn btn-secondary btn-sm">
          Back to Home
        </Link>
      </div>
    );
  }

  // ── Loading state ──
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p style={{ color: "var(--text-muted)" }}>Loading...</p>
      </div>
    );
  }

  // ── Error state ──
  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p style={{ color: "var(--text-muted)" }}>{error}</p>
        <button
          className="btn btn-secondary"
          onClick={() => {
            setError("");
            setAdminId(null);
            localStorage.removeItem("adminUserId");
          }}
        >
          Sign out and retry
        </button>
      </div>
    );
  }

  // ── Main panel ──
  return (
    <div
      style={{ minHeight: "100vh", background: "var(--bg-primary)", padding: "48px 24px" }}
    >
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 8 }}>
          <Link href="/" className="btn btn-secondary btn-sm">
            Back
          </Link>
          <div>
            <h1 style={{ marginBottom: 4 }}>Moderation Panel</h1>
            <p style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
              Review pending game submissions and video clips
            </p>
          </div>
        </div>

        {/* Signed-in indicator */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            marginBottom: 32,
          }}
        >
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => {
              localStorage.removeItem("adminUserId");
              setAdminId(null);
              setAdminInput("");
            }}
          >
            Sign out
          </button>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: "flex",
            borderBottom: "1px solid var(--bg-elevated)",
            marginBottom: 24,
          }}
        >
          {(["games", "clips"] as const).map((tab) => {
            const count = tab === "games" ? games.length : clips.length;
            const label = tab === "games" ? "Games" : "Clips";
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  background: "none",
                  border: "none",
                  borderBottom: isActive
                    ? "2px solid var(--accent-primary)"
                    : "2px solid transparent",
                  padding: "10px 20px",
                  cursor: "pointer",
                  color: isActive ? "var(--text-primary)" : "var(--text-muted)",
                  fontSize: "0.95rem",
                  fontWeight: isActive ? 600 : 400,
                  transition: "color 150ms ease, border-color 150ms ease",
                  marginBottom: -1,
                }}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>

        {/* Tab content */}
        {activeTab === "games" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {games.length === 0 ? (
              <div className="card" style={{ border: "1px solid var(--bg-elevated)" }}>
                <p
                  style={{
                    color: "var(--text-muted)",
                    textAlign: "center",
                    padding: "32px 0",
                  }}
                >
                  No pending games
                </p>
              </div>
            ) : (
              games.map((game) => (
                <GameCard
                  key={game.game_id}
                  game={game}
                  adminId={adminId}
                  onRemove={removeGame}
                />
              ))
            )}
          </div>
        )}

        {activeTab === "clips" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {clips.length === 0 ? (
              <div className="card" style={{ border: "1px solid var(--bg-elevated)" }}>
                <p
                  style={{
                    color: "var(--text-muted)",
                    textAlign: "center",
                    padding: "32px 0",
                  }}
                >
                  No pending clips
                </p>
              </div>
            ) : (
              clips.map((clip) => (
                <ClipCard
                  key={clip.clip_id}
                  clip={clip}
                  adminId={adminId}
                  onRemove={removeClip}
                />
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
