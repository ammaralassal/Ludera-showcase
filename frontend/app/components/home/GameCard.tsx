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

// Deterministic gradient from title string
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
  return (
    <Link href={`/feed?game=${game.game_id}`} className="group block">
      <div className="card !p-0 overflow-hidden transition-transform group-hover:scale-[1.02]">
        {/* Cover image placeholder */}
        <div
          className="w-full aspect-[16/10] flex items-center justify-center relative"
          style={{ background: coverGradient(game.title) }}
        >
          <span className="text-3xl font-bold text-white/20 select-none">
            {game.title.charAt(0)}
          </span>

          {/* Friends Playing Tag - positioned in top right corner */}
          {friendsPlaying && friendsPlaying.length > 0 && (
            <div className="absolute top-2 right-2">
              <FriendsPlayingTag friends={friendsPlaying} variant="compact" />
            </div>
          )}
        </div>

        <div className="p-4 space-y-2">
          <h3 className="text-sm font-semibold truncate">{game.title}</h3>
          <p className="text-xs text-[var(--text-muted)] truncate">
            {game.studio_name ?? game.developer_username}
          </p>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-xs text-[var(--text-muted)]">
              {game.platform}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs text-white ${statusColor(game.status)}`}
            >
              {statusLabel(game.status)}
            </span>
            {game.clip_count > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--accent-primary)]/20 text-xs text-[var(--accent-primary)]">
                {game.clip_count} clip{game.clip_count !== 1 ? "s" : ""}
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
