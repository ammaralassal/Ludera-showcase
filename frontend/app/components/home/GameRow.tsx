"use client";

import { useEffect, useState } from "react";
import type { GameWithDeveloper } from "@/lib/homepageApi";
import { getFriendsPlayingBatch, type FriendPlayingUser } from "@/lib/followsApi";
import GameCard from "./GameCard";

interface Props {
  title: string;
  subtitle?: string;
  games: GameWithDeveloper[];
}

export default function GameRow({ title, subtitle, games }: Props) {
  const [friendsByGame, setFriendsByGame] = useState<Record<string, FriendPlayingUser[]>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    const currentUserId = window.localStorage.getItem("currentUserId");
    if (!currentUserId || games.length === 0) return;

    let cancelled = false;
    const ids = games.map((g) => g.game_id);
    getFriendsPlayingBatch(ids, currentUserId)
      .then((data) => {
        if (cancelled) return;
        const flat: Record<string, FriendPlayingUser[]> = {};
        for (const [gameId, payload] of Object.entries(data)) {
          flat[gameId] = payload.friends_playing;
        }
        setFriendsByGame(flat);
      })
      .catch(() => {
        // Non-fatal — friends-playing badges just don't appear.
      });
    return () => {
      cancelled = true;
    };
  }, [games]);

  if (games.length === 0) return null;

  return (
    <section className="space-y-4">
      <div>
        <h2>{title}</h2>
        {subtitle && (
          <p className="text-sm text-[var(--text-muted)] mt-1">{subtitle}</p>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {games.map((game) => (
          <GameCard
            key={game.game_id}
            game={game}
            friendsPlaying={friendsByGame[game.game_id]}
          />
        ))}
      </div>
    </section>
  );
}
