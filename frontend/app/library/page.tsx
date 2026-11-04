"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { listLibrary, NotSignedInError, type LibraryGame } from "../../lib/libraryApi";
import { getSessionUser } from "../../lib/auth";

function developerName(game: LibraryGame): string {
  return game.studio_name ?? `@${game.developer_username}`;
}

function Cover({ game }: { game: LibraryGame }) {
  if (game.cover_image_url) {
    return (
      <img
        src={game.cover_image_url}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
    );
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[var(--bg-elevated)]">
      <span className="text-4xl font-bold text-white/25">{game.title.charAt(0)}</span>
    </div>
  );
}

export default function LibraryPage() {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [games, setGames] = useState<LibraryGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setUserId(getSessionUser()?.user_id ?? null);
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setError(null);
    listLibrary()
      .then((rows) => {
        if (!cancelled) setGames(rows);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof NotSignedInError) setUserId(null);
        else setError("Couldn't load your library.");
      });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  function retry() {
    setGames(null);
    setError(null);
    setAttempt((n) => n + 1);
  }

  if (userId === undefined || (userId && games === null && !error)) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <p role="status" className="text-[var(--text-muted)]">
          Loading your library…
        </p>
      </main>
    );
  }

  if (!userId) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center">
        <h1>Library</h1>
        <p className="text-[var(--text-muted)] max-w-md">
          Log in to see games you save.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen">
      <div className="max-w-5xl mx-auto px-6 py-12">
        <h1 className="mb-8">Library</h1>
        {error && (
          <div role="alert" className="card text-center py-10">
            <p className="text-[var(--text-primary)]">{error}</p>
            <p className="mt-2 text-[var(--text-muted)]">Check your connection and try again.</p>
            <button type="button" className="btn btn-secondary mt-6" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {games && games.length === 0 && (
          <div className="card text-center py-10">
            <p className="text-[var(--text-primary)]">Your library is empty.</p>
            <p className="mt-2 text-[var(--text-muted)] max-w-md mx-auto">
              Open a game and choose Save, or choose View Details on a feed clip and save it there. Saved games show up here.
            </p>
            <Link href="/feed" className="btn btn-primary mt-6 inline-flex">
              Browse the feed
            </Link>
          </div>
        )}
        {games && games.length > 0 && (
          <ul
            className="grid gap-4 list-none p-0 m-0"
            style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}
          >
            {games.map((game) => (
              <li key={game.game_id}>
                <article className="card !p-0 overflow-hidden">
                  <Link href={`/game/${game.game_id}`} className="block">
                    <div className="relative w-full" style={{ aspectRatio: "2 / 3" }}>
                      <Cover game={game} />
                    </div>
                    <div className="p-3 space-y-1">
                      <h2 className="text-sm font-semibold truncate">{game.title}</h2>
                      <p className="text-xs text-[var(--text-muted)] truncate">{developerName(game)}</p>
                    </div>
                  </Link>
                </article>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
