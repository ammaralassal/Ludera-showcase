import Link from "next/link";
import type { GameWithDeveloper } from "@/lib/homepageApi";

interface Props {
  game: GameWithDeveloper;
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

export default function HeroBanner({ game }: Props) {
  return (
    <section className="relative w-full overflow-hidden rounded-2xl">
      {/* Gradient background */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(135deg, #1a1040 0%, #0d2137 40%, #0a1628 100%)",
        }}
      />
      {/* Decorative accent glow */}
      <div
        className="absolute top-0 right-0 w-1/2 h-full opacity-30"
        style={{
          background:
            "radial-gradient(ellipse at 70% 30%, var(--accent-primary) 0%, transparent 70%)",
        }}
      />

      <div className="relative z-10 flex flex-col justify-end px-8 py-12 md:px-12 md:py-16 min-h-[340px] md:min-h-[420px]">
        {/* Status badge */}
        <span className="inline-block w-fit px-3 py-1 mb-4 rounded-full text-xs font-medium bg-[var(--accent-primary)] text-white">
          {statusLabel(game.status)}
        </span>

        <h1 className="text-3xl md:text-5xl font-bold mb-2">{game.title}</h1>

        <p className="text-[var(--text-muted)] text-sm mb-1">
          by{" "}
          <Link
            href={`/user/${game.developer_username}`}
            className="text-[var(--accent-primary)] hover:underline"
          >
            {game.studio_name ?? game.developer_username}
          </Link>
        </p>

        {game.description && (
          <p className="text-[var(--text-muted)] max-w-xl mt-2 text-sm md:text-base leading-relaxed line-clamp-3">
            {game.description}
          </p>
        )}

        <div className="flex flex-wrap gap-3 mt-6">
          {game.demo_url && (
            <a href={game.demo_url} className="btn btn-primary">
              Play Demo
            </a>
          )}
          <Link href="/feed" className="btn btn-secondary">
            Watch Clips
          </Link>
        </div>
      </div>
    </section>
  );
}
