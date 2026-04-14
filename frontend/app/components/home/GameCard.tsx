import Link from "next/link";
import type { GameWithDeveloper } from "@/lib/homepageApi";
import type { FriendPlayingUser } from "@/lib/followsApi";
import FriendsPlayingTag from "../friends-playing-tag";

interface Props {
  game: GameWithDeveloper;
  friendsPlaying?: FriendPlayingUser[];
}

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

function statusColor(status: string) {
  switch (status) {
    case "released":
      return "bg-green-600";
    case "early_access":
      return "bg-yellow-600";
    default:
      return "bg-[var(--bg-elevated)]";
  }
}

// Deterministic gradient from title string (cover-image fallback)
function coverGradient(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h1 = Math.abs(hash) % 360;
  const h2 = (h1 + 40) % 360;
  return `linear-gradient(135deg, hsl(${h1}, 60%, 25%) 0%, hsl(${h2}, 50%, 15%) 100%)`;
}

export default function GameCard({ game, friendsPlaying }: Props) {
  const hasCover = !!game.cover_image_url;
  const studio = game.studio_name ?? game.developer_username;
  const gameHref = `/game/${game.game_id}`;
  const userHref = `/user/${game.developer_username}`;

  return (
    <article className="card !p-0 overflow-hidden group transition-transform hover:scale-[1.02]">
      {/* Cover → game detail */}
      <Link href={gameHref} className="block">
        <div
          className="relative w-full overflow-hidden"
          style={{ aspectRatio: "2 / 3" }}
        >
          {hasCover ? (
            <img
              src={game.cover_image_url!}
              alt={game.title}
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{ background: coverGradient(game.title) }}
            >
              <span className="text-5xl font-bold text-white/20 select-none">
                {game.title.charAt(0)}
              </span>
            </div>
          )}

          {/* Friends Playing Tag (top-right) */}
          {friendsPlaying && friendsPlaying.length > 0 && (
            <div className="absolute top-2 right-2">
              <FriendsPlayingTag friends={friendsPlaying} variant="compact" />
            </div>
          )}

          {/* Bottom chip row over a soft gradient for legibility */}
          <div
            className="absolute bottom-0 left-0 right-0 px-3 pt-8 pb-3 flex flex-wrap items-center gap-1.5"
            style={{
              background:
                "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.7) 100%)",
            }}
          >
            <span
              className={`px-2 py-0.5 rounded-full text-[0.65rem] font-medium text-white ${statusColor(
                game.status,
              )}`}
            >
              {statusLabel(game.status)}
            </span>
            {game.clip_count > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--accent-primary)]/90 text-[0.65rem] font-medium text-white">
                {game.clip_count} clip{game.clip_count !== 1 ? "s" : ""}
              </span>
            )}
          </div>
        </div>
      </Link>

      {/* Title + studio + platform */}
      <div className="p-3 space-y-1">
        <Link href={gameHref} className="block">
          <h3 className="text-sm font-semibold truncate hover:text-[var(--accent-primary)] transition-colors">
            {game.title}
          </h3>
        </Link>
        <p className="text-xs text-[var(--text-muted)] truncate">
          <Link
            href={userHref}
            className="hover:text-[var(--accent-primary)] hover:underline transition-colors"
          >
            {studio}
          </Link>
          <span className="mx-1.5 opacity-50">·</span>
          <span>{game.platform}</span>
        </p>
      </div>
    </article>
  );
}
