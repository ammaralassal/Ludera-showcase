"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { FriendPlayingUser } from "../../lib/followsApi";
import { attachClipWatch } from "../../lib/clipWatch";
import FriendsPlayingTag from "./friends-playing-tag";

type ViewMode = "desktop" | "phone";

interface VideoCardProps {
  video: {
    id: string;
    videoUrl: string;
    gameTitle: string;
    developerName: string;
    developerUsername: string;
  };
  isVisible: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  viewMode?: ViewMode;
  onViewDetails?: () => void;
  friendsPlaying?: FriendPlayingUser[];
}

export default function VideoCard({
  video,
  isVisible,
  isMuted,
  onToggleMute,
  viewMode = "desktop",
  onViewDetails,
  friendsPlaying,
}: VideoCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!videoRef.current) return;

    if (isVisible) {
      videoRef.current.play().catch(() => {
        // Autoplay may be blocked
      });
    } else {
      videoRef.current.pause();
    }
  }, [isVisible]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    return attachClipWatch(el, video.id);
  }, [video.id]);

  const handleCanPlay = () => {
    setIsLoading(false);
  };

  const handleWaiting = () => {
    setIsLoading(true);
  };

  const handlePlaying = () => {
    setIsLoading(false);
  };

  const isPhone = viewMode === "phone";

  return (
    <div
      className={`relative w-full snap-start snap-always bg-black flex items-center justify-center overflow-hidden ${
        isPhone ? "h-[956px]" : "h-screen"
      }`}
    >
      {/* Loading indicator */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-[var(--bg-primary)] z-10">
          <div className="w-10 h-10 border-2 border-[var(--text-muted)] border-t-[var(--accent-primary)] rounded-full animate-spin" />
        </div>
      )}

      {/* Video */}
      <video
        ref={videoRef}
        src={video.videoUrl}
        loop
        muted={isMuted}
        playsInline
        preload="auto"
        onCanPlay={handleCanPlay}
        onWaiting={handleWaiting}
        onPlaying={handlePlaying}
        className="h-full w-full object-cover"
      />

      {/* Overlay - only show in desktop mode */}
      <div className="absolute inset-0 pointer-events-none">
        {/* Gradient overlay for text readability - desktop only */}
        {!isPhone && (
          <div className="absolute bottom-0 left-0 right-0 h-64 bg-gradient-to-t from-black/80 to-transparent" />
        )}

        {/* Content - desktop only */}
        {!isPhone && (
          <div className="absolute bottom-0 left-0 right-0 p-6 pb-16 pointer-events-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <h2 className="text-2xl font-semibold text-white mb-2">
                  {video.gameTitle}
                </h2>

                <Link
                  href={`/user/${video.developerUsername}`}
                  className="text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] transition-colors font-medium"
                >
                  @{video.developerName}
                </Link>
              </div>

              {/* Friends Playing Tag */}
              {friendsPlaying && friendsPlaying.length > 0 && (
                <FriendsPlayingTag friends={friendsPlaying} variant="full" />
              )}
            </div>

            <div className="flex gap-3 mt-4">
              <button className="btn btn-primary text-sm">
                Add to Library
              </button>
              <button
                className="btn btn-secondary text-sm"
                onClick={onViewDetails}
              >
                View Details
              </button>
            </div>
          </div>
        )}

        {/* Mute toggle - always visible */}
        <button
          onClick={onToggleMute}
          className={`absolute w-10 h-10 rounded-full bg-white/10 backdrop-blur flex items-center justify-center pointer-events-auto hover:bg-white/20 transition-colors ${
            isPhone ? "bottom-16 right-6" : "top-6 right-6"
          }`}
          aria-label={isMuted ? "Unmute" : "Mute"}
        >
          {isMuted ? (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth="2"
            >
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth="2"
            >
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}
