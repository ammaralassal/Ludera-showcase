"use client";

import { useEffect, useState } from "react";

import PostCard from "../components/post-card";
import GameDetailsModal from "../components/game-details-modal";
import Link from "next/link";
import { fetchFeed, type VideoClip } from "../../lib/videosApi";
import { fetchPostFeed, type Post } from "../../lib/postsApi";

// ─── Types ────────────────────────────────────────────────────────────────────

interface FeedVideo {
  id: string;
  gameId: string;
  videoUrl: string;
  gameTitle: string;
  developerName: string;
  developerUsername: string;
  description: string;
  genre: string;
  platform: string;
  releaseStatus: string;
  tags: string[];
}

/** Raw merged feed — one entry per piece of content, used for data fetching */
type FeedItem =
  | { kind: "video"; data: FeedVideo; sortKey: string }
  | { kind: "post"; data: Post; sortKey: string };

type ViewMode = "desktop" | "phone";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function clipToFeedVideo(clip: VideoClip): FeedVideo {
  return {
    id: clip.clip_id,
    gameId: clip.game_id,
    videoUrl: clip.playback_url,
    gameTitle: clip.title,
    developerName: "Developer",
    developerUsername: clip.developer_id,
    description: "",
    genre: "",
    platform: "",
    releaseStatus: "",
    tags: [],
  };
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function FeedPage() {
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("desktop");
  const [selectedGame, setSelectedGame] = useState<FeedVideo | null>(null);

  // ── Side effects ────────────────────────────────────────────────────────────

  // Fetch videos + posts in parallel, merge newest-first.
  // allSettled so a backend outage still shows mock posts (and vice versa).
  useEffect(() => {
    Promise.allSettled([fetchFeed(20, 0), fetchPostFeed()])
      .then(([videoResult, postResult]) => {
        const videoItems: FeedItem[] =
          videoResult.status === "fulfilled"
            ? videoResult.value.items.map((clip) => ({
                kind: "video" as const,
                data: clipToFeedVideo(clip),
                sortKey: clip.uploaded_at,
              }))
            : [];

        const postItems: FeedItem[] =
          postResult.status === "fulfilled"
            ? postResult.value.map((post) => ({
                kind: "post" as const,
                data: post,
                sortKey: post.published_at,
              }))
            : [];

        // ISO 8601 strings sort lexicographically — no Date parsing needed
        const merged = [...videoItems, ...postItems].sort(
          (a, b) => (a.sortKey < b.sortKey ? 1 : -1)
        );
        setFeedItems(merged);
      })
      .finally(() => setLoading(false));
  }, []);

  // Persist view mode across sessions
  useEffect(() => {
    const savedView = localStorage.getItem("feed-view-mode") as ViewMode;
    if (savedView) setViewMode(savedView);
  }, []);

  const toggleViewMode = () => {
    const newMode = viewMode === "desktop" ? "phone" : "desktop";
    setViewMode(newMode);
    localStorage.setItem("feed-view-mode", newMode);
  };

  // ── Loading / empty states ──────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <p className="text-[var(--text-muted)]">Loading feed...</p>
      </div>
    );
  }

  if (feedItems.length === 0) {
    return (
      <div className="h-screen bg-[var(--bg-primary)] flex flex-col items-center justify-center gap-6">
        <p className="text-[var(--text-muted)] text-lg">No clips yet</p>
        <p className="text-[var(--text-muted)] text-sm">
          Be the first to upload a gameplay clip!
        </p>
        <Link href="/dev/create" className="btn btn-primary">
          Create Developer Profile
        </Link>
      </div>
    );
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  // ── Desktop view: regular scrollable column (same layout as game page) ──────
  if (viewMode === "desktop") {
    return (
      <div className="min-h-screen">
        <div className="max-w-3xl mx-auto px-6 py-12 space-y-8">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1>Feed</h1>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Latest from developers you follow
              </p>
            </div>
            <button
              onClick={toggleViewMode}
              className="btn btn-secondary btn-sm flex items-center gap-2 flex-shrink-0"
              aria-label="Switch to phone view"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
                <line x1="12" y1="18" x2="12" y2="18" />
              </svg>
              Phone View
            </button>
          </div>

          {/* Feed items */}
          <div className="space-y-4">
            {feedItems.map((item) =>
              item.kind === "video" ? (
                <div key={item.data.id} className="card overflow-hidden">
                  <video
                    src={item.data.videoUrl}
                    controls
                    className="w-full rounded-lg aspect-video object-contain bg-black"
                  />
                  <div className="mt-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{item.data.gameTitle}</p>
                      <p className="text-sm text-[var(--text-muted)] truncate">
                        @{item.data.developerUsername}
                      </p>
                    </div>
                    <button
                      className="btn btn-secondary btn-sm flex-shrink-0"
                      onClick={() => setSelectedGame(item.data)}
                    >
                      View Details
                    </button>
                  </div>
                </div>
              ) : (
                <PostCard
                  key={item.data.post_id}
                  post={item.data}
                  isVisible={true}
                  viewMode="desktop"
                  standalone={false}
                />
              )
            )}
          </div>

          <Link
            href="/"
            className="text-sm text-[var(--text-muted)] hover:text-[var(--accent-primary)] inline-block"
          >
            &larr; Back to Home
          </Link>
        </div>

        <GameDetailsModal
          game={selectedGame}
          isOpen={!!selectedGame}
          onClose={() => setSelectedGame(null)}
        />
      </div>
    );
  }

  // ── Phone view: scrollable column inside phone mockup ───────────────────────
  return (
    <div className="h-screen bg-[var(--bg-primary)] flex items-center justify-center">
      {/* Fixed controls */}
      <Link
        href="/"
        className="fixed top-20 left-6 z-50 btn btn-secondary btn-sm flex items-center gap-2 !rounded-full"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
        Back to Home
      </Link>

      <button
        onClick={toggleViewMode}
        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--accent-primary)] text-sm text-white hover:bg-[var(--accent-primary-hover)] transition-colors flex items-center gap-2"
        aria-label="Switch to desktop view"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </svg>
        Desktop View
      </button>

      {/* Phone mockup */}
      <div className="relative">
        <div className="w-[440px] h-[956px] rounded-[55px] border-[12px] border-[#1a1a1a] bg-[var(--bg-primary)] shadow-2xl overflow-hidden relative">
          {/* Notch */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 w-[126px] h-[37px] bg-black rounded-full z-20" />

          {/* Scrollable content */}
          <div className="h-full w-full overflow-y-auto pt-14 pb-6">
            <div className="px-3 space-y-3">
              {feedItems.map((item) =>
                item.kind === "video" ? (
                  <div key={item.data.id} className="card overflow-hidden !p-3">
                    <video
                      src={item.data.videoUrl}
                      controls
                      className="w-full rounded-lg aspect-video object-contain bg-black"
                    />
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{item.data.gameTitle}</p>
                        <p className="text-xs text-[var(--text-muted)] truncate">
                          @{item.data.developerUsername}
                        </p>
                      </div>
                      <button
                        className="btn btn-secondary btn-sm flex-shrink-0 text-xs"
                        onClick={() => setSelectedGame(item.data)}
                      >
                        Details
                      </button>
                    </div>
                  </div>
                ) : (
                  <PostCard
                    key={item.data.post_id}
                    post={item.data}
                    isVisible={true}
                    viewMode="phone"
                    standalone={false}
                  />
                )
              )}
            </div>
          </div>
        </div>
      </div>

      <GameDetailsModal
        game={selectedGame}
        isOpen={!!selectedGame}
        onClose={() => setSelectedGame(null)}
      />
    </div>
  );
}