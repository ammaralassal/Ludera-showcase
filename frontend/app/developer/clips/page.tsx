"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import VideoUploader from "../../../components/VideoUploader";
import {
  listClips,
  deleteClip,
  type VideoClip,
  formatBytes,
  formatDuration,
} from "../../../lib/videosApi";
import { getMyGames, type Game } from "../../../lib/gamesApi";
import { useSession } from "../../../lib/useSession";

// Remembers which of the developer's games was last selected (not an identity).
const LS_GAME_ID = "game_id";

export default function DeveloperClipsPage() {
  const { user, ready } = useSession();
  const isDeveloper = !!user?.roles.includes("developer");
  const [myGames, setMyGames] = useState<Game[]>([]);
  const [gamesLoaded, setGamesLoaded] = useState(false);
  const [gameId, setGameId] = useState<string | null>(null);
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [loadingClips, setLoadingClips] = useState(false);
  const [clipsError, setClipsError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showUploader, setShowUploader] = useState(false);

  // Load the signed-in developer's games and pick the one to manage.
  useEffect(() => {
    if (!ready || !isDeveloper) return;
    getMyGames()
      .then((games) => {
        setMyGames(games);
        const stored = localStorage.getItem(LS_GAME_ID);
        const chosen = games.find((g) => g.game_id === stored) ?? games[0];
        setGameId(chosen?.game_id ?? null);
      })
      .catch(() => setMyGames([]))
      .finally(() => setGamesLoaded(true));
  }, [ready, isDeveloper]);

  const gameApprovalStatus = myGames.find((g) => g.game_id === gameId)?.approval_status ?? null;

  const handleSelectGame = (id: string) => {
    setGameId(id);
    localStorage.setItem(LS_GAME_ID, id);
    setShowUploader(false);
  };

  const loadClips = useCallback(async () => {
    if (!isDeveloper || !gameId) return;
    setLoadingClips(true);
    setClipsError(null);
    try {
      const data = await listClips(gameId);
      setClips(data.items);
    } catch (err) {
      setClipsError(err instanceof Error ? err.message : "Failed to load clips.");
    } finally {
      setLoadingClips(false);
    }
  }, [isDeveloper, gameId]);

  useEffect(() => {
    void loadClips();
  }, [loadClips]);

  const handleUploadSuccess = useCallback((clip: VideoClip) => {
    setClips((prev) => [clip, ...prev]);
    setShowUploader(false);
  }, []);

  const handleDelete = useCallback(
    async (clipId: string) => {
      if (!confirm("Remove this clip? The file will be soft-deleted.")) return;
      setDeletingId(clipId);
      try {
        await deleteClip(clipId);
        setClips((prev) => prev.filter((c) => c.clip_id !== clipId));
      } catch (err) {
        alert(err instanceof Error ? err.message : "Failed to delete clip.");
      } finally {
        setDeletingId(null);
      }
    },
    [],
  );

  if (!ready || (isDeveloper && !gamesLoaded)) {
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--bg-primary)" }}>
        <p style={{ color: "var(--text-muted)" }}>Loading…</p>
      </main>
    );
  }

  if (!user || !isDeveloper || !gameId) {
    const [message, href, label] = !user
      ? ["Log in with your developer account to manage clips.", "/login?next=/developer/clips", "Log in"]
      : !isDeveloper
        ? ["You need a developer account to access this page.", "/dev/create", "Become a Developer"]
        : ["Create a game first, then come back to upload clips.", "/developer/games/create", "Create a Game"];
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--bg-primary)", padding: "32px 16px" }}>
        <div style={{ maxWidth: "360px", textAlign: "center" }}>
          <div style={{ fontSize: "2rem", marginBottom: "16px" }}>🔒</div>
          <h2 style={{ margin: "0 0 8px", color: "var(--text-primary)" }}>Access Restricted</h2>
          <p style={{ color: "var(--text-muted)", fontSize: "0.875rem", marginBottom: "24px" }}>
            {message}
          </p>
          <Link href={href} className="btn btn-primary">{label}</Link>
        </div>
      </main>
    );
  }

  const isApproved = gameApprovalStatus === "approved";

  return (
    <main style={{ minHeight: "100vh", backgroundColor: "var(--bg-primary)", padding: "48px 16px" }}>
      <div style={{ maxWidth: "720px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "32px" }}>

        {/* Header */}
        <header>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", fontWeight: 600, color: "var(--accent-primary)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "8px" }}>
            <span>Developer Portal</span>
            <ChevronRightIcon />
            <span>Gameplay Clips</span>
          </div>
          <h1 style={{ margin: "0 0 6px", color: "var(--text-primary)" }}>Gameplay Clips</h1>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.875rem" }}>
            Upload short MP4 clips (max 50 MB, max 2 min) to showcase your game on the platform.
          </p>
        </header>

        {/* Game picker (developers can own several games) */}
        {myGames.length > 1 && (
          <div>
            <label htmlFor="game-picker" style={{ display: "block", fontSize: "0.8125rem", color: "var(--text-muted)", marginBottom: "6px" }}>
              Game
            </label>
            <select id="game-picker" value={gameId} onChange={(e) => handleSelectGame(e.target.value)}>
              {myGames.map((g) => (
                <option key={g.game_id} value={g.game_id}>{g.title}</option>
              ))}
            </select>
          </div>
        )}

        {/* Approval notice */}
        {gameApprovalStatus && !isApproved && (
          <div style={{ borderRadius: "12px", border: "1px solid #FFB40044", backgroundColor: "#FFB40010", padding: "16px 20px" }}>
            <p style={{ margin: "0 0 4px", fontSize: "0.875rem", fontWeight: 600, color: "#FFB400" }}>
              {gameApprovalStatus === "pending_approval" ? "⏳ Awaiting Approval" : "❌ Game Rejected"}
            </p>
            <p style={{ margin: 0, fontSize: "0.8125rem", color: "#FFB40099" }}>
              {gameApprovalStatus === "pending_approval"
                ? "Your game is pending platform review. Clip uploads will be enabled once an admin approves it."
                : "Your game was rejected. Visit your developer profile to view the reason and resubmit."}
            </p>
          </div>
        )}

        {/* Upload section */}
        <section style={{ borderRadius: "12px", border: "1px solid var(--bg-elevated)", backgroundColor: "var(--bg-secondary)", padding: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
            <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 600, color: "var(--text-primary)" }}>
              Upload a new clip
            </h2>
            {!showUploader && isApproved && (
              <button onClick={() => setShowUploader(true)} className="btn btn-primary btn-sm" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <PlusIcon />
                New clip
              </button>
            )}
          </div>

          {!isApproved ? (
            <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--text-muted)" }}>
              Clip uploads are available once your game is approved.
            </p>
          ) : showUploader ? (
            <>
              <VideoUploader gameId={gameId} onSuccess={handleUploadSuccess} />
              <button
                onClick={() => setShowUploader(false)}
                style={{ marginTop: "12px", fontSize: "0.8125rem", color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                Cancel
              </button>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--text-muted)" }}>
              Click &ldquo;New clip&rdquo; to open the upload interface.
            </p>
          )}
        </section>

        {/* Clips list */}
        <section style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 600, color: "var(--text-primary)" }}>
              Your clips{clips.length > 0 && <span style={{ fontWeight: 400, color: "var(--text-muted)", marginLeft: "8px" }}>({clips.length})</span>}
            </h2>
            <button
              onClick={() => void loadClips()}
              disabled={loadingClips}
              style={{ fontSize: "0.8125rem", color: "var(--accent-primary)", background: "none", border: "none", cursor: "pointer", opacity: loadingClips ? 0.5 : 1 }}
            >
              {loadingClips ? "Refreshing…" : "Refresh"}
            </button>
          </div>

          {clipsError && (
            <div style={{ padding: "12px 16px", borderRadius: "8px", backgroundColor: "#ef444420", border: "1px solid #ef444440", fontSize: "0.875rem", color: "#f87171" }}>
              {clipsError}
            </div>
          )}

          {loadingClips && clips.length === 0 && (
            <p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: "0.875rem", padding: "48px 0" }}>Loading clips…</p>
          )}

          {!loadingClips && clips.length === 0 && !clipsError && (
            <div style={{ textAlign: "center", padding: "64px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
              <FilmIcon />
              <p style={{ margin: 0, fontSize: "0.875rem", fontWeight: 500, color: "var(--text-muted)" }}>No clips yet</p>
              <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--text-muted)", opacity: 0.7 }}>Upload your first gameplay clip to showcase your game.</p>
              {isApproved && (
                <button onClick={() => setShowUploader(true)} style={{ marginTop: "8px", fontSize: "0.875rem", fontWeight: 600, color: "var(--accent-primary)", background: "none", border: "none", cursor: "pointer" }}>
                  Upload a clip
                </button>
              )}
            </div>
          )}

          {clips.length > 0 && (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "12px" }}>
              {clips.map((clip) => (
                <ClipCard
                  key={clip.clip_id}
                  clip={clip}
                  deleting={deletingId === clip.clip_id}
                  onDelete={() => void handleDelete(clip.clip_id)}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

const STATUS_BADGE: Record<string, { label: string; color: string; bg: string }> = {
  pending_approval: { label: "Pending review", color: "#FFB400", bg: "#FFB40020" },
  rejected: { label: "Rejected", color: "#f87171", bg: "#ef444420" },
  active: { label: "Live", color: "#4ade80", bg: "#22c55e20" },
};

function ClipCard({ clip, deleting, onDelete }: { clip: VideoClip; deleting: boolean; onDelete: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const badge = STATUS_BADGE[clip.status];

  return (
    <li style={{ borderRadius: "12px", border: "1px solid var(--bg-elevated)", backgroundColor: "var(--bg-secondary)", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "16px", padding: "16px" }}>
        {/* Thumbnail */}
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? "Collapse preview" : "Expand preview"}
          style={{ width: "96px", height: "56px", borderRadius: "8px", backgroundColor: "var(--bg-elevated)", flexShrink: 0, overflow: "hidden", position: "relative", border: "none", cursor: "pointer" }}
        >
          <video src={clip.playback_url} style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.8 }} preload="none" muted />
          <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "white" }}>
            {expanded ? <CollapseIcon /> : <PlayIcon />}
          </span>
        </button>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <p style={{ margin: 0, fontWeight: 500, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {clip.title}
            </p>
            {badge && (
              <span style={{ flexShrink: 0, padding: "2px 8px", borderRadius: "999px", fontSize: "0.6875rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", color: badge.color, backgroundColor: badge.bg }}>
                {badge.label}
              </span>
            )}
          </div>
          <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--text-muted)" }}>
            {formatBytes(clip.file_size_bytes)}
            {clip.duration_seconds !== null && ` · ${formatDuration(clip.duration_seconds)}`}
            {" · "}
            {new Date(clip.uploaded_at).toLocaleDateString()}
          </p>
        </div>

        {/* Delete */}
        <button
          onClick={onDelete}
          disabled={deleting}
          aria-label="Delete clip"
          style={{ padding: "8px", borderRadius: "8px", color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", opacity: deleting ? 0.5 : 1, flexShrink: 0 }}
          onMouseEnter={(e) => (e.currentTarget.style.color = "#f87171")}
          onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-muted)")}
        >
          {deleting ? <SpinnerIcon /> : <TrashIcon />}
        </button>
      </div>

      {clip.status === "rejected" && clip.rejection_reason && (
        <div style={{ borderTop: "1px solid #ef444440", padding: "10px 16px", backgroundColor: "#ef444410", fontSize: "0.8125rem", color: "#f87171" }}>
          <strong style={{ fontWeight: 600 }}>Rejection reason:</strong> {clip.rejection_reason}
        </div>
      )}

      {expanded && (
        <div style={{ borderTop: "1px solid var(--bg-elevated)", backgroundColor: "#000" }}>
          <video src={clip.playback_url} controls autoPlay style={{ width: "100%", maxHeight: "384px", objectFit: "contain", display: "block" }} />
        </div>
      )}
    </li>
  );
}

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  width: 16,
  height: 16,
  "aria-hidden": true,
};

function PlusIcon() { return <svg {...iconProps}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>; }
function PlayIcon() { return <svg {...iconProps}><polygon points="5 3 19 12 5 21 5 3" /></svg>; }
function CollapseIcon() { return <svg {...iconProps}><polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" /><line x1="10" y1="14" x2="21" y2="3" /><line x1="3" y1="21" x2="14" y2="10" /></svg>; }
function TrashIcon() { return <svg {...iconProps}><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" /></svg>; }
function ChevronRightIcon() { return <svg {...iconProps}><polyline points="9 18 15 12 9 6" /></svg>; }
function FilmIcon() { return <svg {...{ ...iconProps, width: 40, height: 40, stroke: "var(--text-muted)", opacity: 0.4 }}><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" /><line x1="7" y1="2" x2="7" y2="22" /><line x1="17" y1="2" x2="17" y2="22" /><line x1="2" y1="12" x2="22" y2="12" /><line x1="2" y1="7" x2="7" y2="7" /><line x1="2" y1="17" x2="7" y2="17" /><line x1="17" y1="17" x2="22" y2="17" /><line x1="17" y1="7" x2="22" y2="7" /></svg>; }
function SpinnerIcon() { return <svg {...iconProps} className="animate-spin"><circle cx="12" cy="12" r="10" strokeOpacity="0.25" /><path d="M12 2a10 10 0 0110 10" strokeLinecap="round" /></svg>; }
