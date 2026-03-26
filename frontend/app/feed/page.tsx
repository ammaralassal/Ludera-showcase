"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import VideoCard from "../components/video-card";
import GameDetailsModal from "../components/game-details-modal";
import Link from "next/link";
import { fetchFeed, type VideoClip } from "../../lib/videosApi";
import { getFriendsPlayingBatch, type FriendsPlayingData } from "../../lib/followsApi";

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

type ViewMode = "desktop" | "phone";

export default function FeedPage() {
  const [videos, setVideos] = useState<FeedVideo[]>([]);
  const [friendsPlayingMap, setFriendsPlayingMap] = useState<Record<string, FriendsPlayingData>>({});
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("desktop");
  const [selectedGame, setSelectedGame] = useState<FeedVideo | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Get current user ID
  useEffect(() => {
    const userId = localStorage.getItem("currentUserId");
    setCurrentUserId(userId);
  }, []);

  // Fetch clips from API
  useEffect(() => {
    fetchFeed(20, 0)
      .then((data) => {
        setVideos(data.items.map(clipToFeedVideo));
      })
      .catch(() => setVideos([]))
      .finally(() => setLoading(false));
  }, []);

  // Fetch friends playing data for all games
  useEffect(() => {
    async function fetchFriendsPlaying() {
      if (!currentUserId || videos.length === 0) return;

      try {
        const gameIds = [...new Set(videos.map((v) => v.gameId))]; // Unique game IDs
        const data = await getFriendsPlayingBatch(gameIds, currentUserId);
        setFriendsPlayingMap(data);
      } catch (error) {
        console.error("Failed to fetch friends playing data:", error);
      }
    }

    fetchFriendsPlaying();
  }, [currentUserId, videos]);

  // Persist mute state and view mode
  useEffect(() => {
    const savedMute = localStorage.getItem("feed-muted");
    if (savedMute !== null) {
      setIsMuted(savedMute === "true");
    }
    const savedView = localStorage.getItem("feed-view-mode") as ViewMode;
    if (savedView) {
      setViewMode(savedView);
    }
  }, []);

  const toggleMute = () => {
    const newMuted = !isMuted;
    setIsMuted(newMuted);
    localStorage.setItem("feed-muted", String(newMuted));
  };

  const toggleViewMode = () => {
    const newMode = viewMode === "desktop" ? "phone" : "desktop";
    setViewMode(newMode);
    localStorage.setItem("feed-view-mode", newMode);
  };

  // Reset to first video when switching views
  useEffect(() => {
    setCurrentIndex(0);
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [viewMode]);

  // Track which video is in view
  useEffect(() => {
    const container = containerRef.current;
    if (!container || videos.length === 0) return;

    let observer: IntersectionObserver | null = null;

    const timeoutId = setTimeout(() => {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const index = Number(entry.target.getAttribute("data-index"));
              setCurrentIndex(index);
            }
          });
        },
        {
          root: container,
          threshold: 0.5,
        }
      );

      const items = container.querySelectorAll("[data-index]");
      items.forEach((item) => observer?.observe(item));
    }, 100);

    return () => {
      clearTimeout(timeoutId);
      observer?.disconnect();
    };
  }, [viewMode, videos]);

  const getVisibleVideos = useCallback(() => {
    return videos.map((video, index) => {
      const isNearby = Math.abs(index - currentIndex) <= 2;
      return { ...video, index, isNearby };
    });
  }, [videos, currentIndex]);

  // Loading state
  if (loading) {
    return (
      <div className="h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <p className="text-[var(--text-muted)]">Loading feed...</p>
      </div>
    );
  }

  // Empty state
  if (videos.length === 0) {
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

  return (
    <div className="h-screen bg-[var(--bg-primary)] flex items-center justify-center">
      {/* View mode toggle */}
      <>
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
          aria-label={`Switch to ${viewMode === "desktop" ? "phone" : "desktop"} view`}
        >
          {viewMode === "desktop" ? (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
                <line x1="12" y1="18" x2="12" y2="18" />
              </svg>
              Phone View
            </>
          ) : (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
              Desktop View
            </>
          )}
        </button>
      </>

      {/* Phone view layout with side panel */}
      {viewMode === "phone" ? (
        <>
          {/* Info Panel - Left side */}
          <div className="fixed left-12 top-1/2 -translate-y-1/2 w-[320px] z-10">
            {videos[currentIndex] && (
              <div className="space-y-4">
                <h2 className="text-2xl font-semibold">
                  {videos[currentIndex].gameTitle}
                </h2>
                <p className="text-[var(--accent-primary)] font-medium">
                  @{videos[currentIndex].developerName}
                </p>
                {videos[currentIndex].description && (
                  <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                    {videos[currentIndex].description}
                  </p>
                )}
                {videos[currentIndex].tags.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {videos[currentIndex].tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-3 py-1 rounded-full bg-[var(--bg-secondary)] text-xs"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex gap-3 pt-2">
                  <button className="btn btn-primary btn-sm">
                    Add to Library
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setSelectedGame(videos[currentIndex])}
                  >
                    View Details
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Phone mockup */}
          <div className="relative">
            <div className="w-[440px] h-[956px] rounded-[55px] border-[12px] border-[#1a1a1a] bg-black shadow-2xl overflow-hidden relative">
              <div className="absolute top-3 left-1/2 -translate-x-1/2 w-[126px] h-[37px] bg-black rounded-full z-20" />
              <div
                ref={containerRef}
                className="h-full w-full overflow-y-scroll snap-y snap-mandatory"
                style={{ scrollSnapType: "y mandatory" }}
              >
                {getVisibleVideos().map((video) => (
                  <div key={video.id} data-index={video.index}>
                    {video.isNearby ? (
                      <VideoCard
                        video={video}
                        isVisible={video.index === currentIndex}
                        isMuted={isMuted}
                        onToggleMute={toggleMute}
                        viewMode={viewMode}
                        friendsPlaying={friendsPlayingMap[video.gameId]?.friends_playing}
                      />
                    ) : (
                      <div className="h-[956px] w-full snap-start snap-always bg-black" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : (
        /* Desktop view - full width */
        <div
          ref={containerRef}
          className="h-screen w-full overflow-y-scroll snap-y snap-mandatory"
          style={{ scrollSnapType: "y mandatory" }}
        >
          {getVisibleVideos().map((video) => (
            <div key={video.id} data-index={video.index}>
              {video.isNearby ? (
                <VideoCard
                  video={video}
                  isVisible={video.index === currentIndex}
                  isMuted={isMuted}
                  onToggleMute={toggleMute}
                  viewMode={viewMode}
                  onViewDetails={() => setSelectedGame(video)}
                  friendsPlaying={friendsPlayingMap[video.gameId]?.friends_playing}
                />
              ) : (
                <div className="h-screen w-full snap-start snap-always bg-[var(--bg-primary)]" />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Game Details Modal */}
      <GameDetailsModal
        game={selectedGame}
        isOpen={!!selectedGame}
        onClose={() => setSelectedGame(null)}
      />
    </div>
  );
}
