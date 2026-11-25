"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import ClipGameLink from "../components/clip-game-link";
import FeedTabs, { parseFeedTab, type FeedTab } from "../components/feed-tabs";
import FollowingFeedStatus, {
  type FollowingFeedState,
} from "../components/following-feed-status";
import ClipLikeButton from "../components/clip-like-button";
import PostCard from "../components/post-card";
import CommentSection from "../components/comment-section";
import GameDetailsModal from "../components/game-details-modal";
import JevButton from "../components/jev/JevButton";
import JevDrawer from "../components/jev/JevDrawer";
import { useFlip } from "../components/jev/useFlip";
import Link from "next/link";
import {
  fetchFeedForViewer,
  type FeedClip,
  type FeedRanker,
  type FeedTrace,
  type TraceGame,
  type TraceStudio,
} from "../../lib/videosApi";
import WatchedVideo from "../components/watched-video";
import { followGame, followUser, unfollowGame, unfollowUser } from "../../lib/followsApi";
import { fetchPostFeed, type Post } from "../../lib/postsApi";
import {
  fetchFollowingFeed,
  FollowingFeedSignedOutError,
  type FollowingFeedItem,
} from "../../lib/followingFeedApi";
import { GENRES, parseGenre, type Genre } from "../../lib/genres";
import { getSessionUser } from "../../lib/auth";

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
  /** Why this clip was recommended; null when the feed is newest-first */
  reason: string | null;
  commentsCount: number;
  likeCount: number;
  liked: boolean;
}

/** Merged feed — one entry per piece of content */
type FeedItem =
  | { kind: "video"; data: FeedVideo }
  | { kind: "post"; data: Post };

type ViewMode = "desktop" | "phone";

/** One post after every N clips, so posts never push ranked clips off page 1 */
const CLIPS_PER_POST = 2;

/** How many items the Following tab loads (the API maximum) */
const FOLLOWING_LIMIT = 50;

/** localStorage key remembering whether the Jev drawer is open */
const JEV_DRAWER_KEY = "jev-drawer-open";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function clipToFeedVideo(clip: FeedClip): FeedVideo {
  return {
    id: clip.clip_id,
    gameId: clip.game_id,
    videoUrl: clip.playback_url,
    gameTitle: clip.title,
    developerName: clip.developer_username ?? "Developer",
    developerUsername: clip.developer_username ?? clip.developer_id,
    description: "",
    genre: clip.genre ?? "",
    platform: "",
    releaseStatus: "",
    tags: [],
    reason: clip.recommendation_reason,
    commentsCount: clip.comments_count,
    likeCount: clip.like_count,
    liked: clip.liked,
  };
}

/**
 * Keep clips in the order the backend ranked them and slot posts
 * (newest first) in between. Re-sorting everything by date would undo
 * the personalized ranking.
 */
function interleave(videos: FeedVideo[], posts: Post[]): FeedItem[] {
  const queue = [...posts].sort((a, b) =>
    a.published_at < b.published_at ? 1 : -1
  );
  const items: FeedItem[] = [];
  videos.forEach((video, i) => {
    items.push({ kind: "video", data: video });
    if ((i + 1) % CLIPS_PER_POST === 0 && queue.length > 0) {
      items.push({ kind: "post", data: queue.shift()! });
    }
  });
  return [...items, ...queue.map((post) => ({ kind: "post" as const, data: post }))];
}

/** The Following feed is already newest first, so items keep the API order. */
function followingToFeedItem(item: FollowingFeedItem): FeedItem {
  return item.kind === "clip"
    ? { kind: "video", data: clipToFeedVideo(item.clip) }
    : { kind: "post", data: item.post };
}

function itemKey(item: FeedItem): string {
  return item.kind === "video" ? item.data.id : item.data.post_id;
}

function ReasonChip({ reason, flash }: { reason: string | null; flash?: boolean }) {
  if (!reason) return null;
  return (
    <span
      key={reason}
      className={`inline-flex items-center gap-1 mb-1 px-2 py-0.5 rounded-full text-xs bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] ${flash ? "jev-flash" : ""}`}
    >
      <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2l2.9 6.9L22 10l-5.5 4.8L18.2 22 12 18.3 5.8 22l1.7-7.2L2 10l7.1-1.1z" />
      </svg>
      {reason}
    </span>
  );
}

function GenreFilter({
  active,
  onSelect,
  compact,
}: {
  active: Genre | null;
  onSelect: (genre: Genre | null) => void;
  compact?: boolean;
}) {
  const size = compact ? "btn-sm text-xs" : "btn-sm";
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter clips by genre">
      <button
        type="button"
        onClick={() => onSelect(null)}
        aria-pressed={active === null}
        className={`btn ${size} ${active === null ? "btn-primary" : "btn-secondary"}`}
      >
        All
      </button>
      {GENRES.map((g) => (
        <button
          key={g}
          type="button"
          onClick={() => onSelect(active === g ? null : g)}
          aria-pressed={active === g}
          className={`btn ${size} ${active === g ? "btn-primary" : "btn-secondary"}`}
        >
          {g}
        </button>
      ))}
    </div>
  );
}

function NoGenreClips({ genre }: { genre: Genre }) {
  return (
    <p className="text-center text-[var(--text-muted)] py-12">
      No {genre} clips yet. Try another genre.
    </p>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function FeedPage() {
  return (
    <Suspense fallback={null}>
      <FeedPageContent />
    </Suspense>
  );
}

function FeedPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const genre = parseGenre(searchParams.get("genre"));
  const tab = parseFeedTab(searchParams.get("tab"));

  const [videos, setVideos] = useState<FeedVideo[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [personalized, setPersonalized] = useState(false);
  const [ranker, setRanker] = useState<FeedRanker>("recency");
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("desktop");
  const [selectedGame, setSelectedGame] = useState<FeedVideo | null>(null);

  // Following tab
  const [followingItems, setFollowingItems] = useState<FeedItem[]>([]);
  const [followingState, setFollowingState] = useState<FollowingFeedState>("loading");
  const followingSeq = useRef(0);

  // Jev demo drawer
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [trace, setTrace] = useState<FeedTrace | null>(null);
  const [busy, setBusy] = useState(false);
  const [jevError, setJevError] = useState<string | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set());

  const drawerOpenRef = useRef(false);
  const genreRef = useRef(genre);
  const requestSeq = useRef(0);
  const reasonsRef = useRef(new Map<string, string | null>());
  const listRef = useRef<HTMLDivElement>(null);

  // Posts have no genre, so a genre filter shows clips only
  const feedItems = useMemo(
    () => interleave(videos, genre ? [] : posts),
    [videos, posts, genre]
  );
  const shownItems = tab === "following" ? followingItems : feedItems;
  useFlip(listRef, shownItems.map(itemKey).join());

  // ── Data ────────────────────────────────────────────────────────────────────

  // Ranked clips (plus the Jev trace while the drawer is open). Only the
  // latest request wins, so fast follow toggles never show a stale order.
  const loadVideos = useCallback(
    async (viewer: string | null, options: { fresh?: boolean } = {}) => {
      const seq = ++requestSeq.current;
      setBusy(true);
      try {
        // With the drawer open every load is a live Jev call: the drawer is a
        // demo tool, and a cached answer undersells a follow made elsewhere.
        const res = await fetchFeedForViewer(viewer, 20, 0, {
          explain: drawerOpenRef.current,
          fresh: options.fresh ?? drawerOpenRef.current,
          genre: genreRef.current ?? undefined,
        });
        if (seq !== requestSeq.current) return;
        const next = res.items.map(clipToFeedVideo);

        // Flash labels that changed since the last load
        const previous = reasonsRef.current;
        const changed = new Set<string>();
        if (previous.size > 0) {
          next.forEach((v) => {
            if (v.reason && previous.get(v.id) !== v.reason) changed.add(v.id);
          });
        }
        reasonsRef.current = new Map(next.map((v) => [v.id, v.reason]));

        setFlashIds(changed);
        setVideos(next);
        setPersonalized(res.personalized);
        setRanker(res.ranker);
        if (res.trace || !drawerOpenRef.current || !viewer) {
          if (res.trace) setTrace(res.trace);
          setJevError(null);
        } else {
          // The ranked request failed and the feed fell back to newest-first;
          // never leave the drawer describing a ranking that isn't on screen.
          setTrace(null);
          setJevError("Ranking unavailable, showing newest first.");
        }
      } catch {
        if (seq === requestSeq.current) {
          setJevError("Couldn't reach the backend. Showing the last result.");
        }
      } finally {
        if (seq === requestSeq.current) setBusy(false);
      }
    },
    []
  );

  // First load: ranked videos + posts in parallel. allSettled so a backend
  // outage still shows mock posts (and vice versa).
  useEffect(() => {
    const viewer = getSessionUser()?.user_id ?? null;
    let open = false;
    try {
      open = localStorage.getItem(JEV_DRAWER_KEY) === "1";
    } catch {
      // storage unavailable: drawer starts closed
    }
    drawerOpenRef.current = open;
    setViewerId(viewer);
    setDrawerOpen(open);
    Promise.allSettled([loadVideos(viewer), fetchPostFeed().then(setPosts)]).finally(() =>
      setLoading(false)
    );
  }, [loadVideos]);

  // Following tab: newest clips and posts from followed developers. Only the
  // latest request wins; a reload keeps the current list on screen.
  const loadFollowing = useCallback(async () => {
    const seq = ++followingSeq.current;
    setFollowingState((state) => (state === "ready" ? state : "loading"));
    try {
      const res = await fetchFollowingFeed(FOLLOWING_LIMIT);
      if (seq !== followingSeq.current) return;
      setFollowingItems(res.items.map(followingToFeedItem));
      setFollowingState(
        res.following_count === 0 ? "no-follows" : res.items.length === 0 ? "no-content" : "ready"
      );
    } catch (error) {
      if (seq !== followingSeq.current) return;
      setFollowingState(error instanceof FollowingFeedSignedOutError ? "signed-out" : "error");
    }
  }, []);

  // Load when the Following tab opens, and again when the window comes back
  // (e.g. after following someone in another tab)
  useEffect(() => {
    if (tab !== "following") return;
    loadFollowing();
    const onVisible = () => {
      if (document.visibilityState === "visible") loadFollowing();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [tab, loadFollowing]);

  const selectTab = (next: FeedTab) => {
    router.replace(next === "following" ? "/feed?tab=following" : "/feed", { scroll: false });
  };

  // Reload when the genre in the URL changes (chip click, back/forward)
  useEffect(() => {
    if (genreRef.current === genre) return;
    genreRef.current = genre;
    reasonsRef.current = new Map();
    loadVideos(viewerId);
  }, [genre, loadVideos, viewerId]);

  const selectGenre = (next: Genre | null) => {
    router.replace(next ? `/feed?genre=${encodeURIComponent(next)}` : "/feed", {
      scroll: false,
    });
  };

  // Re-rank when the tab comes back, e.g. after following someone elsewhere
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") loadVideos(viewerId);
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadVideos, viewerId]);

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

  // ── Jev drawer actions ──────────────────────────────────────────────────────

  const setDrawer = (open: boolean) => {
    drawerOpenRef.current = open;
    setDrawerOpen(open);
    try {
      localStorage.setItem(JEV_DRAWER_KEY, open ? "1" : "0");
    } catch {
      // storage unavailable: state just won't survive a reload
    }
    if (open) loadVideos(viewerId);
  };

  // Change a follow, then ask Jev again (fresh) so the drawer shows a live call
  const changeFollow = async (id: string, action: () => Promise<void>) => {
    if (!viewerId) return;
    setPending((p) => new Set(p).add(id));
    try {
      await action();
      await loadVideos(viewerId, { fresh: true });
    } catch (error) {
      setJevError(error instanceof Error ? error.message : "Couldn't change that follow.");
    } finally {
      setPending((p) => {
        const next = new Set(p);
        next.delete(id);
        return next;
      });
    }
  };

  const toggleStudio = (studio: TraceStudio) =>
    changeFollow(studio.user_id, () =>
      studio.followed ? unfollowUser(studio.user_id) : followUser(studio.user_id)
    );

  const toggleGame = (game: TraceGame) =>
    changeFollow(game.game_id, () =>
      game.followed ? unfollowGame(game.game_id) : followGame(game.game_id)
    );

  const jevOpen = drawerOpen && tab === "for-you";
  const jevUi = tab === "for-you" && (
    <>
      {!drawerOpen && <JevButton trace={trace} busy={busy} onClick={() => setDrawer(true)} />}
      <JevDrawer
        open={drawerOpen}
        trace={trace}
        busy={busy}
        error={jevError}
        hasViewer={!!viewerId}
        pending={pending}
        onClose={() => setDrawer(false)}
        onAskAgain={() => loadVideos(viewerId, { fresh: true })}
        onToggleStudio={toggleStudio}
        onToggleGame={toggleGame}
      />
    </>
  );

  // ── Loading / empty states ──────────────────────────────────────────────────

  if (loading && tab === "for-you") {
    return (
      <div className="h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <p className="text-[var(--text-muted)]">Loading feed...</p>
      </div>
    );
  }

  if (feedItems.length === 0 && !genre && tab === "for-you") {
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
      <div className={`min-h-screen jev-shift ${jevOpen ? "jev-open" : ""}`}>
        <div className="max-w-3xl mx-auto px-6 py-12 space-y-8">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1>Feed</h1>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                {tab === "following"
                  ? "Newest clips and posts from developers you follow"
                  : personalized
                  ? "Picked for you from the studios and games you follow"
                  : ranker === "watch"
                    ? "Trending by watch time this week"
                    : "Newest clips from indie developers"}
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

          <FeedTabs active={tab} onSelect={selectTab} />

          {tab === "for-you" ? (
            <>
              <GenreFilter active={genre} onSelect={selectGenre} />
              {genre && feedItems.length === 0 && <NoGenreClips genre={genre} />}
            </>
          ) : (
            <FollowingFeedStatus state={followingState} onRetry={loadFollowing} />
          )}

          {/* Feed items */}
          <div className="space-y-4" ref={listRef}>
            {shownItems.map((item) => (
              <div key={itemKey(item)} data-flip-id={itemKey(item)}>
              {item.kind === "video" ? (
                <div key={item.data.id} className="card overflow-hidden">
                  <WatchedVideo
                    clipId={item.data.id}
                    src={item.data.videoUrl}
                    controls
                    aria-label={`Gameplay clip: ${item.data.gameTitle}`}
                    className="w-full rounded-lg aspect-video object-contain bg-black"
                  />
                  <div className="mt-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <ReasonChip reason={item.data.reason} flash={flashIds.has(item.data.id)} />
                      <ClipGameLink
                        clipId={item.data.id}
                        gameId={item.data.gameId}
                        source="feed"
                        title="Open the game page"
                        className="block font-medium truncate text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                      >
                        {item.data.gameTitle}
                      </ClipGameLink>
                      <Link
                        href={`/user/${item.data.developerUsername}`}
                        className="block text-sm text-[var(--text-muted)] hover:text-[var(--accent-primary)] truncate"
                      >
                        @{item.data.developerUsername}
                      </Link>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <ClipLikeButton
                        clipId={item.data.id}
                        likeCount={item.data.likeCount}
                        liked={item.data.liked}
                      />
                      <button
                        className="btn btn-secondary btn-sm flex-shrink-0"
                        onClick={() => setSelectedGame(item.data)}
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                  <CommentSection
                    target={{ kind: "clip", id: item.data.id }}
                    initialCount={item.data.commentsCount}
                  />
                </div>
              ) : (
                <PostCard
                  key={item.data.post_id}
                  post={item.data}
                  isVisible={true}
                  viewMode="desktop"
                  standalone={false}
                />
              )}
              </div>
            ))}
          </div>

          <Link
            href="/"
            className="text-sm text-[var(--text-muted)] hover:text-[var(--accent-primary)] inline-block"
          >
            &larr; Back to Home
          </Link>
        </div>

        {jevUi}

        <GameDetailsModal
          game={selectedGame}
          isOpen={!!selectedGame}
          onClose={() => setSelectedGame(null)}
          currentUserId={viewerId}
        />
      </div>
    );
  }

  // ── Phone view: scrollable column inside phone mockup ───────────────────────
  return (
    <div
      className={`h-screen bg-[var(--bg-primary)] flex items-center justify-center jev-shift ${jevOpen ? "jev-open" : ""}`}
    >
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
            <div className="px-3 pb-3 space-y-3">
              <FeedTabs active={tab} onSelect={selectTab} compact />
              {tab === "for-you" ? (
                <>
                  <GenreFilter active={genre} onSelect={selectGenre} compact />
                  {genre && feedItems.length === 0 && <NoGenreClips genre={genre} />}
                </>
              ) : (
                <FollowingFeedStatus state={followingState} onRetry={loadFollowing} />
              )}
            </div>
            <div className="px-3 space-y-3" ref={listRef}>
              {shownItems.map((item) => (
                <div key={itemKey(item)} data-flip-id={itemKey(item)}>
                {item.kind === "video" ? (
                  <div key={item.data.id} className="card overflow-hidden !p-3">
                    <WatchedVideo
                      clipId={item.data.id}
                      src={item.data.videoUrl}
                      controls
                      aria-label={`Gameplay clip: ${item.data.gameTitle}`}
                      className="w-full rounded-lg aspect-video object-contain bg-black"
                    />
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <ReasonChip reason={item.data.reason} flash={flashIds.has(item.data.id)} />
                        <ClipGameLink
                          clipId={item.data.id}
                          gameId={item.data.gameId}
                          source="feed"
                          title="Open the game page"
                          className="block font-medium text-sm truncate text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                        >
                          {item.data.gameTitle}
                        </ClipGameLink>
                        <Link
                          href={`/user/${item.data.developerUsername}`}
                          className="block text-xs text-[var(--text-muted)] hover:text-[var(--accent-primary)] truncate"
                        >
                          @{item.data.developerUsername}
                        </Link>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <ClipLikeButton
                          clipId={item.data.id}
                          likeCount={item.data.likeCount}
                          liked={item.data.liked}
                        />
                        <button
                          className="btn btn-secondary btn-sm flex-shrink-0 text-xs"
                          onClick={() => setSelectedGame(item.data)}
                        >
                          Details
                        </button>
                      </div>
                    </div>
                    <CommentSection
                      target={{ kind: "clip", id: item.data.id }}
                      initialCount={item.data.commentsCount}
                      compact
                    />
                  </div>
                ) : (
                  <PostCard
                    key={item.data.post_id}
                    post={item.data}
                    isVisible={true}
                    viewMode="phone"
                    standalone={false}
                  />
                )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {jevUi}

      <GameDetailsModal
        game={selectedGame}
        isOpen={!!selectedGame}
        onClose={() => setSelectedGame(null)}
        currentUserId={viewerId}
      />
    </div>
  );
}