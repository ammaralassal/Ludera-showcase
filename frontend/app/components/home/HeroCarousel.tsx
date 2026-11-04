"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { classifyDemo, demoActionLabel } from "@/lib/demoSource";
import type { GameWithDeveloper } from "@/lib/homepageApi";

interface Props {
  games: GameWithDeveloper[];
}

const AUTOPLAY_MS = 6000;

function statusLabel(status: string) {
  switch (status) {
    case "early_access":
      return "Early Access";
    case "released":
      return "Released";
    case "in_development":
      return "In Development";
    default:
      return status;
  }
}

function coverGradient(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h1 = Math.abs(hash) % 360;
  const h2 = (h1 + 40) % 360;
  return `linear-gradient(135deg, hsl(${h1}, 60%, 25%) 0%, hsl(${h2}, 50%, 15%) 100%)`;
}

export default function HeroCarousel({ games }: Props) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const regionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (reducedMotion || paused || games.length <= 1) return;
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % games.length);
    }, AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [reducedMotion, paused, games.length]);

  const goTo = useCallback(
    (next: number) => {
      if (games.length === 0) return;
      setIndex(((next % games.length) + games.length) % games.length);
    },
    [games.length],
  );

  const handleKey = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goTo(index - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goTo(index + 1);
      }
    },
    [goTo, index],
  );

  if (games.length === 0) return null;

  const game = games[index];
  const demo = classifyDemo(game.demo_url);
  const hasCover = !!game.cover_image_url;

  const arrowSvgProps = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const arrowButtonClass =
    "shrink-0 self-center w-11 h-11 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] flex items-center justify-center transition-colors border border-[var(--bg-elevated)]";

  return (
    <section
      ref={regionRef}
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured games"
      tabIndex={0}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={handleKey}
      className="outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-primary)] rounded-2xl"
    >
      <div className="flex items-stretch gap-3">
        {games.length > 1 && (
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            aria-label="Previous slide"
            className={arrowButtonClass}
          >
            <svg {...arrowSvgProps}>
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        )}

        {/* Banner — clipped, owns cover + overlay + slide content + dots */}
        <div className="relative flex-1 overflow-hidden rounded-2xl min-h-[340px] md:min-h-[420px]">
          {/* Cover or gradient background */}
          <div className="absolute inset-0">
            {hasCover ? (
              <img
                src={game.cover_image_url!}
                alt=""
                aria-hidden="true"
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="w-full h-full"
                style={{ background: coverGradient(game.title) }}
              />
            )}
          </div>

          {/* Dark gradient overlay for text legibility */}
          <div
            className="absolute inset-0"
            aria-hidden="true"
            style={{
              background:
                "linear-gradient(90deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.55) 50%, rgba(0,0,0,0.25) 100%)",
            }}
          />

          {/* Slide content */}
          <div
            key={game.game_id}
            className="relative z-10 flex flex-col justify-end px-8 py-12 md:px-12 md:py-16 h-full"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${games.length}: ${game.title}`}
          >
            <span className="inline-block w-fit px-3 py-1 mb-4 rounded-full text-xs font-medium bg-[var(--accent-primary)] text-white">
              {statusLabel(game.status)}
            </span>

            <h1 className="text-3xl md:text-5xl font-bold mb-2 text-white drop-shadow">
              {game.title}
            </h1>

            <p className="text-white/80 text-sm mb-1">
              by{" "}
              <Link
                href={`/user/${game.developer_username}`}
                className="text-[var(--accent-primary)] hover:underline"
              >
                {game.studio_name ?? game.developer_username}
              </Link>
            </p>

            {game.description && (
              <p className="text-white/75 max-w-xl mt-2 text-sm md:text-base leading-relaxed line-clamp-3">
                {game.description}
              </p>
            )}

            <div className="flex flex-wrap gap-3 mt-6">
              {demo.kind === "embed" && (
                <Link href={`/game/${game.game_id}?tab=demos&play=1`} className="btn btn-primary">
                  {demoActionLabel(demo)}
                </Link>
              )}
              {(demo.kind === "store" || demo.kind === "external") && (
                <a
                  href={demo.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                >
                  {demoActionLabel(demo)} ↗
                </a>
              )}
              <Link href={`/game/${game.game_id}`} className="btn btn-secondary">
                View Game
              </Link>
            </div>
          </div>

          {/* Dot pagination — stays inside the banner, anchored bottom */}
          {games.length > 1 && (
            <div
              className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex gap-2"
              role="tablist"
              aria-label="Carousel pagination"
            >
              {games.map((g, i) => (
                <button
                  key={g.game_id}
                  type="button"
                  role="tab"
                  aria-label={`Go to slide ${i + 1}: ${g.title}`}
                  aria-selected={i === index}
                  onClick={() => goTo(i)}
                  className={`h-2 rounded-full transition-all ${
                    i === index
                    ? "w-6 bg-white"
                    : "w-2 bg-white/40 hover:bg-white/70"
                }`}
                />
              ))}
            </div>
          )}
        </div>

        {games.length > 1 && (
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            aria-label="Next slide"
            className={arrowButtonClass}
          >
            <svg {...arrowSvgProps}>
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        )}
      </div>

      {/* Live region announcing current slide for screen readers */}
      <p className="sr-only" aria-live="polite">
        Slide {index + 1} of {games.length}: {game.title}
      </p>
    </section>
  );
}
