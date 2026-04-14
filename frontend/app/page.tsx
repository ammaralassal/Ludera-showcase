"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchHomepage, type HomepageData } from "@/lib/homepageApi";
import HeroCarousel from "./components/home/HeroCarousel";
import TrendingClips from "./components/home/TrendingClips";
import CategoryBrowse from "./components/home/CategoryBrowse";
import GameRow from "./components/home/GameRow";
import FeaturedDevelopers from "./components/home/FeaturedDevelopers";

function SkeletonBlock({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-[var(--bg-secondary)] ${className}`}
    />
  );
}

function GameRowSkeleton() {
  return (
    <div>
      <SkeletonBlock className="w-48 h-7 mb-4" />
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonBlock key={i} className="aspect-[2/3]" />
        ))}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-10 px-6 md:px-12 py-8 max-w-[1400px] mx-auto">
      {/* Hero skeleton */}
      <SkeletonBlock className="w-full h-[340px] md:h-[420px]" />
      {/* Clips skeleton */}
      <div>
        <SkeletonBlock className="w-40 h-7 mb-4" />
        <div className="flex gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="w-[280px] h-[200px] shrink-0" />
          ))}
        </div>
      </div>
      {/* Two game rows */}
      <GameRowSkeleton />
      <GameRowSkeleton />
      {/* Categories skeleton */}
      <div>
        <SkeletonBlock className="w-48 h-7 mb-4" />
        <div className="flex gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonBlock key={i} className="w-24 h-9 rounded-full" />
          ))}
        </div>
      </div>
      {/* Devs skeleton */}
      <div>
        <SkeletonBlock className="w-56 h-7 mb-4" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-[140px]" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [data, setData] = useState<HomepageData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetchHomepage()
      .then(setData)
      .catch(() => setError(true));
  }, []);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6">
        <h1 className="text-3xl">Ludera</h1>
        <p className="text-[var(--text-muted)] max-w-md text-center">
          Discover indie games through short video clips. Play demos, follow
          developers, support creators.
        </p>
        <div className="flex gap-4">
          <Link href="/feed" className="btn btn-primary">
            Browse Games
          </Link>
          <Link href="/dev/create" className="btn btn-secondary">
            Developer Portal
          </Link>
        </div>
      </div>
    );
  }

  if (!data) {
    return <LoadingSkeleton />;
  }

  return (
    <div className="max-w-[1400px] mx-auto px-6 md:px-12 py-8 space-y-12">
      {/* Hero carousel */}
      {data.hero_carousel.length > 0 && (
        <HeroCarousel games={data.hero_carousel} />
      )}

      {/* Trending Clips */}
      <TrendingClips clips={data.trending_clips} />

      {/* New & Trending */}
      <GameRow
        title="New & Trending"
        subtitle="Most-watched picks from the latest indie drops"
        games={data.new_and_trending}
      />

      {/* Recently Added */}
      <GameRow
        title="Recently Added"
        subtitle="Fresh on Ludera this week"
        games={data.recently_added}
      />

      {/* Browse by Category */}
      <CategoryBrowse categories={data.categories} />

      {/* Featured Developers */}
      <FeaturedDevelopers developers={data.featured_developers} />

      {/* Developer CTA */}
      <section className="py-10 border-t border-[var(--bg-elevated)]">
        <h2 className="text-center mb-6">For Developers</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
          <Link href="/dev/create" className="card text-center group hover:scale-[1.02] transition-transform">
            <div className="w-10 h-10 mx-auto mb-3 rounded-full bg-[var(--accent-primary)]/20 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-primary)" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </div>
            <h3 className="text-sm font-semibold mb-1">Create Profile</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Sign up and set up your developer studio
            </p>
          </Link>

          <Link href="/developer/games/create" className="card text-center group hover:scale-[1.02] transition-transform">
            <div className="w-10 h-10 mx-auto mb-3 rounded-full bg-[var(--accent-secondary)]/20 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-secondary)" strokeWidth="2">
                <rect x="2" y="6" width="20" height="12" rx="2" />
                <path d="M12 12h.01" />
                <path d="M17 12h.01" />
                <path d="M7 12h.01" />
              </svg>
            </div>
            <h3 className="text-sm font-semibold mb-1">Register Game</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Add your game with details and demo link
            </p>
          </Link>

          <Link href="/developer/clips" className="card text-center group hover:scale-[1.02] transition-transform">
            <div className="w-10 h-10 mx-auto mb-3 rounded-full bg-green-500/20 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </div>
            <h3 className="text-sm font-semibold mb-1">Upload Clips</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Upload MP4 gameplay videos for your game
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
