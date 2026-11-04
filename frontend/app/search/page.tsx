"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { searchGames, type GameSearchResult } from "../../lib/gamesApi";
import { GENRES, parseGenre, type Genre } from "../../lib/genres";

const PLATFORMS = ["PC", "Console", "Mobile", "Web", "Multi-platform"];

const STATUS_LABELS: Record<string, string> = {
  in_development: "In Development",
  released: "Released",
  early_access: "Early Access",
};

function GameCard({ game }: { game: GameSearchResult }) {
  const developer = game.studio_name ?? game.developer_username;
  const statusLabel = STATUS_LABELS[game.status] ?? game.status;
  const gameHref = `/game/${game.game_id}`;
  const userHref = `/user/${game.developer_username}`;

  return (
    <article
      className="card"
      style={{
        height: "100%",
        transition: "transform 150ms ease, box-shadow 150ms ease",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLElement).style.transform = "translateY(-2px)";
        (e.currentTarget as HTMLElement).style.boxShadow =
          "0 8px 24px rgba(0,0,0,0.3)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.transform = "";
        (e.currentTarget as HTMLElement).style.boxShadow = "";
      }}
    >
      <Link
        href={gameHref}
        style={{ textDecoration: "none", display: "block" }}
      >
        {/* Cover image placeholder */}
        <div
          style={{
            width: "100%",
            aspectRatio: "16/9",
            borderRadius: "8px",
            background: "var(--bg-elevated)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: "12px",
            overflow: "hidden",
          }}
        >
          <svg
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            style={{ color: "var(--text-muted)" }}
          >
            <rect x="2" y="3" width="20" height="14" rx="2" />
            <path d="M8 21h8M12 17v4" />
          </svg>
        </div>

        <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "6px", color: "var(--text-primary)" }}>
          {game.title}
        </h3>
      </Link>

      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
        <span
          style={{
            fontSize: "0.7rem",
            fontWeight: 500,
            padding: "2px 8px",
            borderRadius: "999px",
            background: "var(--bg-elevated)",
            color: "var(--accent-primary)",
            border: "1px solid var(--accent-primary)",
          }}
        >
          {game.platform}
        </span>
        <span
          style={{
            fontSize: "0.7rem",
            fontWeight: 500,
            padding: "2px 8px",
            borderRadius: "999px",
            background: "var(--bg-elevated)",
            color: "var(--text-muted)",
          }}
        >
          {statusLabel}
        </span>
        {game.genre && (
          <span
            style={{
              fontSize: "0.7rem",
              fontWeight: 500,
              padding: "2px 8px",
              borderRadius: "999px",
              background: "var(--bg-elevated)",
              color: "var(--text-primary)",
            }}
          >
            {game.genre}
          </span>
        )}
      </div>

      {game.description && (
        <p
          style={{
            fontSize: "0.8rem",
            color: "var(--text-muted)",
            marginBottom: "10px",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {game.description}
        </p>
      )}

      <p style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
        by{" "}
        <Link
          href={userHref}
          style={{ color: "var(--text-primary)", textDecoration: "none" }}
          onMouseEnter={(e) =>
            ((e.currentTarget as HTMLElement).style.color =
              "var(--accent-primary)")
          }
          onMouseLeave={(e) =>
            ((e.currentTarget as HTMLElement).style.color =
              "var(--text-primary)")
          }
        >
          {developer}
        </Link>
      </p>
    </article>
  );
}

function SearchPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialQ = searchParams.get("q") ?? "";
  const initialPlatform = searchParams.get("platform") ?? "";
  const initialGenre = parseGenre(searchParams.get("genre"));

  const [query, setQuery] = useState(initialQ);
  const [activePlatform, setActivePlatform] = useState(initialPlatform);
  const [activeGenre, setActiveGenre] = useState<Genre | null>(initialGenre);
  const [results, setResults] = useState<GameSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  const runSearch = useCallback(async (q: string, platform: string, genre: Genre | null) => {
    setLoading(true);
    setError("");
    try {
      const data = await searchGames(q || undefined, platform || undefined, genre ?? undefined);
      setResults(data);
      setSearched(true);
    } catch {
      setError("Failed to load search results. Make sure the backend is running.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Run search on mount if URL has params, or whenever URL params change
  useEffect(() => {
    const q = searchParams.get("q") ?? "";
    const platform = searchParams.get("platform") ?? "";
    const genre = parseGenre(searchParams.get("genre"));
    setQuery(q);
    setActivePlatform(platform);
    setActiveGenre(genre);
    if (q || platform || genre) {
      runSearch(q, platform, genre);
    }
  }, [searchParams, runSearch]);

  function pushSearch(platform: string, genre: Genre | null) {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (platform) params.set("platform", platform);
    if (genre) params.set("genre", genre);
    router.push(`/search?${params.toString()}`);
  }

  function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    pushSearch(activePlatform, activeGenre);
  }

  function handlePlatformToggle(platform: string) {
    const next = activePlatform === platform ? "" : platform;
    setActivePlatform(next);
    pushSearch(next, activeGenre);
  }

  function handleGenreToggle(genre: Genre | null) {
    const next = activeGenre === genre ? null : genre;
    setActiveGenre(next);
    pushSearch(activePlatform, next);
  }

  const showEmptyState = searched && !loading && results.length === 0;
  const showResults = searched && !loading && results.length > 0;

  return (
    <div style={{ minHeight: "100vh", padding: "40px 24px", maxWidth: "1100px", margin: "0 auto" }}>
      {/* Page heading */}
      <div style={{ marginBottom: "32px" }}>
        <h1 style={{ marginBottom: "4px" }}>Browse Games</h1>
        <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
          Search by title or filter by platform and genre
        </p>
      </div>

      {/* Search form */}
      <form onSubmit={handleSubmit} style={{ display: "flex", gap: "10px", marginBottom: "24px" }}>
        <div style={{ position: "relative", flex: 1, maxWidth: "520px" }}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search game titles…"
            style={{ paddingLeft: "40px" }}
            autoFocus
          />
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            style={{
              position: "absolute",
              left: "13px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--text-muted)",
              pointerEvents: "none",
            }}
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      {/* Platform filter chips */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "12px" }}>
        <button
          type="button"
          onClick={() => handlePlatformToggle("")}
          className={activePlatform === "" ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
        >
          All Platforms
        </button>
        {PLATFORMS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => handlePlatformToggle(p)}
            className={activePlatform === p ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Genre filter chips */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "32px" }}>
        <button
          type="button"
          onClick={() => handleGenreToggle(null)}
          className={activeGenre === null ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
        >
          All Genres
        </button>
        {GENRES.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => handleGenreToggle(g)}
            className={activeGenre === g ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
          >
            {g}
          </button>
        ))}
      </div>

      {/* Loading state */}
      {loading && (
        <div style={{ textAlign: "center", padding: "60px 0", color: "var(--text-muted)" }}>
          Searching…
        </div>
      )}

      {/* Error state */}
      {error && (
        <div
          style={{
            padding: "16px",
            borderRadius: "8px",
            background: "rgba(239,68,68,0.1)",
            color: "#f87171",
            fontSize: "0.9rem",
          }}
        >
          {error}
        </div>
      )}

      {/* Empty state */}
      {showEmptyState && (
        <div style={{ textAlign: "center", padding: "80px 0" }}>
          <p style={{ fontSize: "1.1rem", color: "var(--text-muted)", marginBottom: "8px" }}>
            No games found matching your search
          </p>
          {(query || activePlatform || activeGenre) && (
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              Try a different title or clear the platform and genre filters
            </p>
          )}
        </div>
      )}

      {/* Results grid */}
      {showResults && (
        <>
          <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "20px" }}>
            {results.length} game{results.length !== 1 ? "s" : ""} found
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
              gap: "20px",
            }}
          >
            {results.map((game) => (
              <GameCard key={game.game_id} game={game} />
            ))}
          </div>
        </>
      )}

      {/* Prompt when nothing has been searched yet */}
      {!searched && !loading && (
        <div style={{ textAlign: "center", padding: "80px 0", color: "var(--text-muted)" }}>
          <svg
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            style={{ margin: "0 auto 16px", display: "block", opacity: 0.4 }}
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <p>Search for a game title above, or use the platform and genre filters to browse</p>
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchPageContent />
    </Suspense>
  );
}
