import type { GameWithDeveloper } from "@/lib/homepageApi";
import GameCard from "./GameCard";

interface Props {
  games: GameWithDeveloper[];
}

export default function FeaturedGames({ games }: Props) {
  if (games.length === 0) return null;

  return (
    <section>
      <h2 className="mb-4">Featured Games</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {games.map((game) => (
          <GameCard key={game.game_id} game={game} />
        ))}
      </div>
    </section>
  );
}
