"use client";

import { useRef } from "react";
import Link from "next/link";
import type { ClipWithGame } from "@/lib/homepageApi";
import ClipGameLink from "../clip-game-link";

interface Props {
  clips: ClipWithGame[];
}

export default function TrendingClips({ clips }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (dir: "left" | "right") => {
    if (!scrollRef.current) return;
    const amount = 320;
    scrollRef.current.scrollBy({
      left: dir === "left" ? -amount : amount,
      behavior: "smooth",
    });
  };

  if (clips.length === 0) return null;

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h2>Trending Clips</h2>
        <div className="flex gap-2">
          <button
            onClick={() => scroll("left")}
            className="btn btn-secondary btn-sm !rounded-full !p-2"
            aria-label="Scroll left"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            onClick={() => scroll("right")}
            className="btn btn-secondary btn-sm !rounded-full !p-2"
            aria-label="Scroll right"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2"
        style={{ scrollbarWidth: "none" }}
      >
        {clips.map((clip) => (
          <div key={clip.clip_id} className="snap-start shrink-0 w-[280px] group">
            <div className="card !p-0 overflow-hidden">
              <Link href="/feed" className="block" aria-label={`Watch ${clip.title} in the feed`}>
                {/* Video thumbnail */}
                <div className="relative w-full aspect-video bg-black">
                  <video
                    src={clip.playback_url}
                    muted
                    preload="metadata"
                    className="w-full h-full object-cover"
                    onMouseEnter={(e) => {
                      // play() rejects when the source can't load or autoplay
                      // is blocked; a hover preview just stays on its poster.
                      (e.target as HTMLVideoElement).play().catch(() => {});
                    }}
                    onMouseLeave={(e) => {
                      const v = e.target as HTMLVideoElement;
                      v.pause();
                      v.currentTime = 0;
                    }}
                  />
                  {/* Play icon overlay */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <div className="w-10 h-10 rounded-full bg-black/60 flex items-center justify-center">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="white">
                        <polygon points="5,3 19,12 5,21" />
                      </svg>
                    </div>
                  </div>
                  {/* Duration badge */}
                  {clip.duration_seconds && (
                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-black/70 rounded text-xs text-white">
                      {Math.floor(clip.duration_seconds / 60)}:{String(clip.duration_seconds % 60).padStart(2, "0")}
                    </span>
                  )}
                </div>
              </Link>
              <div className="p-3">
                <Link
                  href="/feed"
                  className="block text-sm font-medium truncate text-[var(--text-primary)]"
                >
                  {clip.title}
                </Link>
                <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                  <ClipGameLink
                    clipId={clip.clip_id}
                    gameId={clip.game_id}
                    source="homepage"
                    className="text-[var(--text-muted)] hover:text-[var(--accent-primary)] underline-offset-2 hover:underline"
                  >
                    {clip.game_title}
                  </ClipGameLink>{" "}
                  &middot; {clip.developer_username}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
