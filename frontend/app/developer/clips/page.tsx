"use client";

import { useCallback, useEffect, useState } from "react";
import VideoUploader from "../../../components/VideoUploader";
import {
  listClips,
  deleteClip,
  type VideoClip,
  formatBytes,
  formatDuration,
} from "../../../lib/videosApi";

const LS_DEVELOPER_ID = "developer_id";
const LS_GAME_ID = "game_id";

export default function DeveloperClipsPage() {
  const [developerId, setDeveloperId] = useState<string | null>(null);
  const [gameId, setGameId] = useState<string | null>(null);
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [loadingClips, setLoadingClips] = useState(false);
  const [clipsError, setClipsError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showUploader, setShowUploader] = useState(false);

  useEffect(() => {
    const devId = localStorage.getItem(LS_DEVELOPER_ID);
    const gmId = localStorage.getItem(LS_GAME_ID);
    setDeveloperId(devId);
    setGameId(gmId);
  }, []);

  const loadClips = useCallback(async () => {
    if (!developerId || !gameId) return;
    setLoadingClips(true);
    setClipsError(null);
    try {
      const data = await listClips(developerId, gameId);
      setClips(data.items);
    } catch (err) {
      setClipsError(
        err instanceof Error ? err.message : "Failed to load clips.",
      );
    } finally {
      setLoadingClips(false);
    }
  }, [developerId, gameId]);

  useEffect(() => {
    void loadClips();
  }, [loadClips]);

  const handleUploadSuccess = useCallback((clip: VideoClip) => {
    setClips((prev) => [clip, ...prev]);
    setShowUploader(false);
  }, []);

  const handleDelete = useCallback(
    async (clipId: string) => {
      if (!developerId) return;
      if (
        !confirm(
          "Remove this clip from your portal? The file will be soft-deleted.",
        )
      )
        return;
      setDeletingId(clipId);
      try {
        await deleteClip(developerId, clipId);
        setClips((prev) => prev.filter((c) => c.clip_id !== clipId));
      } catch (err) {
        alert(err instanceof Error ? err.message : "Failed to delete clip.");
      } finally {
        setDeletingId(null);
      }
    },
    [developerId],
  );

  if (!developerId || !gameId) {
    return <AccessDenied />;
  }

  return (
    <main className="min-h-screen bg-gray-50 dark:bg-gray-950 py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-10">
        {}
        <header className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">
            <span>Developer Portal</span>
            <ChevronRightIcon className="h-3 w-3" />
            <span>Gameplay Clips</span>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
            Gameplay Clips
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Upload short MP4 clips (max&nbsp;50&nbsp;MB, max&nbsp;2&nbsp;min) to
            showcase your game in the portal. Clips are stored securely on AWS
            S3 and streamed via a CDN.
          </p>
        </header>

        {}
        <section className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
              Upload a new clip
            </h2>
            {!showUploader && (
              <button
                onClick={() => setShowUploader(true)}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 transition-colors duration-150"
              >
                <PlusIcon className="h-4 w-4" />
                New clip
              </button>
            )}
          </div>

          {showUploader ? (
            <>
              <VideoUploader
                developerId={developerId}
                gameId={gameId}
                onSuccess={handleUploadSuccess}
              />
              <button
                onClick={() => setShowUploader(false)}
                className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                Cancel
              </button>
            </>
          ) : (
            <p className="text-sm text-gray-400 dark:text-gray-500">
              Click &ldquo;New clip&rdquo; to open the upload interface.
            </p>
          )}
        </section>

        {}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
              Your clips
              {clips.length > 0 && (
                <span className="ml-2 text-sm font-normal text-gray-400">
                  ({clips.length})
                </span>
              )}
            </h2>
            <button
              onClick={() => void loadClips()}
              disabled={loadingClips}
              className="text-xs text-indigo-500 hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-50"
            >
              {loadingClips ? "Refreshing…" : "Refresh"}
            </button>
          </div>

          {clipsError && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300"
            >
              {clipsError}
            </div>
          )}

          {loadingClips && clips.length === 0 && (
            <div className="py-12 text-center text-sm text-gray-400">
              Loading clips…
            </div>
          )}

          {!loadingClips && clips.length === 0 && !clipsError && (
            <EmptyState onUpload={() => setShowUploader(true)} />
          )}

          {clips.length > 0 && (
            <ul className="space-y-4">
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

function ClipCard({
  clip,
  deleting,
  onDelete,
}: {
  clip: VideoClip;
  deleting: boolean;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <li className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden">
      {/* Header row */}
      <div className="flex items-center gap-4 p-4">
        {/* Thumbnail button */}
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? "Collapse preview" : "Expand preview"}
          className="w-24 h-14 rounded-lg bg-gray-900 flex-shrink-0 overflow-hidden relative group"
        >
          <video
            src={clip.playback_url}
            className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
            preload="none"
            muted
          />
          <span className="absolute inset-0 flex items-center justify-center text-white">
            {expanded ? (
              <CollapseIcon className="h-5 w-5" />
            ) : (
              <PlayIcon className="h-5 w-5" />
            )}
          </span>
        </button>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <p className="font-medium text-gray-900 dark:text-gray-100 truncate">
            {clip.title}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">
            {formatBytes(clip.file_size_bytes)}
            {clip.duration_seconds !== null &&
              ` · ${formatDuration(clip.duration_seconds)}`}
            {" · "}
            {new Date(clip.uploaded_at).toLocaleDateString()}
          </p>
        </div>

        {/* Actions */}
        <button
          onClick={onDelete}
          disabled={deleting}
          aria-label="Delete clip"
          className="p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50 transition-colors"
        >
          {deleting ? (
            <SpinnerIcon className="h-4 w-4 animate-spin" />
          ) : (
            <TrashIcon className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Expanded player */}
      {expanded && (
        <div className="border-t border-gray-100 dark:border-gray-800 bg-black">
          <video
            src={clip.playback_url}
            controls
            autoPlay
            className="w-full max-h-96 object-contain"
          />
        </div>
      )}
    </li>
  );
}

function EmptyState({ onUpload }: { onUpload: () => void }) {
  return (
    <div className="py-16 text-center space-y-3">
      <FilmIcon className="h-12 w-12 text-gray-300 dark:text-gray-600 mx-auto" />
      <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
        No clips yet
      </p>
      <p className="text-xs text-gray-400">
        Upload your first gameplay clip to showcase your game.
      </p>
      <button
        onClick={onUpload}
        className="mt-2 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
      >
        Upload a clip
      </button>
    </div>
  );
}

function AccessDenied() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 px-4">
      <div className="max-w-sm text-center space-y-4">
        <LockIcon className="h-12 w-12 text-red-400 mx-auto" />
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
          Access Restricted
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          This page is only accessible to users with the{" "}
          <strong className="text-gray-700 dark:text-gray-300">
            Developer
          </strong>{" "}
          role.
          <br />
          If you are a developer, please sign in to continue.
        </p>
        <a
          href="/"
          className="inline-block mt-2 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          Return to home
        </a>
      </div>
    </main>
  );
}

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...iconProps}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}
function PlayIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...iconProps}>
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}
function CollapseIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...iconProps}>
      <polyline points="4 14 10 14 10 20" />
      <polyline points="20 10 14 10 14 4" />
      <line x1="10" y1="14" x2="21" y2="3" />
      <line x1="3" y1="21" x2="14" y2="10" />
    </svg>
  );
}
function TrashIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...iconProps}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" />
    </svg>
  );
}
function ChevronRightIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...iconProps}>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}
function FilmIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...iconProps}>
      <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" />
      <line x1="7" y1="2" x2="7" y2="22" />
      <line x1="17" y1="2" x2="17" y2="22" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <line x1="2" y1="7" x2="7" y2="7" />
      <line x1="2" y1="17" x2="7" y2="17" />
      <line x1="17" y1="17" x2="22" y2="17" />
      <line x1="17" y1="7" x2="22" y2="7" />
    </svg>
  );
}
function LockIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...iconProps}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
  );
}
function SpinnerIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...iconProps}>
      <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
      <path d="M12 2a10 10 0 0110 10" strokeLinecap="round" />
    </svg>
  );
}
