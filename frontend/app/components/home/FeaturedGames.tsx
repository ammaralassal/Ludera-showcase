"use client";

import { useEffect, useState } from "react";
import type { GameWithDeveloper } from "@/lib/homepageApi";
import { getFriendsPlayingBatch, type FriendsPlayingData } from "@/lib/followsApi";
import GameCard from "./GameCard";

interface Props {
  games: GameWithDeveloper[];
}

export default function FeaturedGames({ games }: Props) {
  const [friendsPlayingMap, setFriendsPlayingMap] = useState<
    Record<string, FriendsPlayingData>
  >({});
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    // Get current user ID from localStorage
    const userId = localStorage.getItem("currentUserId");
    setCurrentUserId(userId);
  }, []);

  useEffect(() => {
    async function fetchFriendsPlaying() {
      if (!currentUserId || games.length === 0) return;

      try {
        const gameIds = games.map((g) => g.game_id);
        const data = await getFriendsPlayingBatch(gameIds, currentUserId);
        setFriendsPlayingMap(data);
      } catch (error) {
        console.error("Failed to fetch friends playing data:", error);
      }
    }

    fetchFriendsPlaying();
  }, [currentUserId, games]);

  if (games.length === 0) return null;

  return (
    <section>
      <h2 className="mb-4">Featured Games</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {games.map((game) => (
          <GameCard
            key={game.game_id}
            game={game}
            friendsPlaying={friendsPlayingMap[game.game_id]?.friends_playing}
          />
        ))}
      </div>
    </section>
  );
}
