"use client";

import { useEffect, useRef, useState } from "react";
import VideoCard from "../components/video-card";
import GameDetailsModal from "../components/game-details-modal";
import Link from "next/link";

// Sample videos (Google's public test videos)
const MOCK_VIDEOS = [
  {
    id: "1",
    videoUrl: "https://storage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
    gameTitle: "Dragon's Quest",
    developerName: "Blender Studio",
    developerUsername: "blender-studio",
    description: "An epic fantasy adventure following a warrior on her quest to save a baby dragon.",
    genre: "Action RPG",
    platform: "PC, Console",
    releaseStatus: "Released",
    tags: ["Fantasy", "Action", "Story-Rich", "Indie"],
  },
  {
    id: "2",
    videoUrl: "https://storage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
    gameTitle: "Tears of Steel",
    developerName: "Nova Interactive",
    developerUsername: "nova-interactive",
    description: "A sci-fi action game set in a dystopian future with intense combat and deep narrative.",
    genre: "Sci-Fi Action",
    platform: "PC",
    releaseStatus: "Early Access",
    tags: ["Sci-Fi", "Action", "Cinematic", "Story-Rich"],
  },
  {
    id: "3",
    videoUrl: "https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    gameTitle: "Forest Rumble",
    developerName: "Peach Games",
    developerUsername: "peach-games",
    description: "A quirky action game where you play as a giant rabbit defending the forest.",
    genre: "Action Comedy",
    platform: "PC, Mobile",
    releaseStatus: "Released",
    tags: ["Comedy", "Action", "Casual", "Family-Friendly"],
  },
  {
    id: "4",
    videoUrl: "https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
    gameTitle: "Machine Dreams",
    developerName: "Orange Open",
    developerUsername: "orange-open",
    description: "A surreal puzzle adventure through a mysterious mechanical world.",
    genre: "Puzzle Adventure",
    platform: "PC, Console",
    releaseStatus: "Released",
    tags: ["Surreal", "Puzzle", "Atmospheric", "Artistic"],
  },
];

type ViewMode = "desktop" | "phone";

export default function FeedPage() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("desktop");
  const [selectedGame, setSelectedGame] = useState<typeof MOCK_VIDEOS[0] | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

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
    // Scroll container to top when view changes
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [viewMode]);

  // Track which video is in view
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let observer: IntersectionObserver | null = null;

    // Small delay to ensure DOM is ready after view switch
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
  }, [viewMode]);

  // Only render current, prev, and next videos for performance
  const getVisibleVideos = () => {
    return MOCK_VIDEOS.map((video, index) => {
      const isNearby = Math.abs(index - currentIndex) <= 2;
      return { ...video, index, isNearby };
    });
  };

  return (
    <div className="h-screen bg-[var(--bg-primary)] flex items-center justify-center">
      {/* View mode toggle */}
      <>
        <Link 
          href="/"
          className="fixed top-6 left-6 z-50 btn btn-secondary btn-sm flex items-center gap-2 !rounded-full"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          Back to Home
        </Link>

        <button
          onClick={toggleViewMode}
          className="fixed top-20 left-6 z-50 px-4 py-2 rounded-full bg-[var(--accent-primary)] text-sm text-white hover:bg-[var(--accent-primary-hover)] transition-colors flex items-center gap-2"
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
          {/* Info Panel - Left side (absolute positioned) */}
          <div className="fixed left-12 top-1/2 -translate-y-1/2 w-[320px] z-10">
            {MOCK_VIDEOS[currentIndex] && (
              <div className="space-y-4">
                <h2 className="text-2xl font-semibold">
                  {MOCK_VIDEOS[currentIndex].gameTitle}
                </h2>
                <p className="text-[var(--accent-primary)] font-medium">
                  @{MOCK_VIDEOS[currentIndex].developerName}
                </p>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  {MOCK_VIDEOS[currentIndex].description}
                </p>
                <div className="flex flex-wrap gap-2">
                  {MOCK_VIDEOS[currentIndex].tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-3 py-1 rounded-full bg-[var(--bg-secondary)] text-xs"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <div className="flex gap-3 pt-2">
                  <button className="btn btn-primary btn-sm">
                    Add to Library
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setSelectedGame(MOCK_VIDEOS[currentIndex])}
                  >
                    View Details
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Phone mockup - iPhone 16 Pro Max: 440x956 CSS pixels (centered) */}
          <div className="relative">
            {/* Phone frame */}
            <div className="w-[440px] h-[956px] rounded-[55px] border-[12px] border-[#1a1a1a] bg-black shadow-2xl overflow-hidden relative">
              {/* Dynamic Island */}
              <div className="absolute top-3 left-1/2 -translate-x-1/2 w-[126px] h-[37px] bg-black rounded-full z-20" />

              {/* Video container */}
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
