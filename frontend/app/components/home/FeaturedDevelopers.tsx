import Link from "next/link";
import type { DeveloperCard as DeveloperCardType } from "@/lib/homepageApi";

interface Props {
  developers: DeveloperCardType[];
}

export default function FeaturedDevelopers({ developers }: Props) {
  if (developers.length === 0) return null;

  return (
    <section>
      <h2 className="mb-4">Featured Developers</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {developers.map((dev) => (
          <Link
            key={dev.user_id}
            href={`/user/${dev.username}`}
            className="group block"
          >
            <div className="card flex items-start gap-4 transition-transform group-hover:scale-[1.02]">
              {/* Avatar */}
              {dev.avatar_url ? (
                <img
                  src={dev.avatar_url}
                  alt={dev.studio_name}
                  className="w-12 h-12 rounded-full bg-[var(--bg-elevated)] shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center shrink-0">
                  <span className="text-lg font-bold text-[var(--text-muted)]">
                    {dev.studio_name.charAt(0)}
                  </span>
                </div>
              )}

              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">
                  {dev.studio_name}
                </p>
                {dev.bio && (
                  <p className="text-xs text-[var(--text-muted)] mt-1 line-clamp-2">
                    {dev.bio}
                  </p>
                )}
                <span className="inline-block mt-2 text-xs text-[var(--accent-primary)]">
                  View Profile &rarr;
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
