import Link from "next/link";

interface Props {
  /** Genres that have at least one approved game */
  categories: string[];
}

export default function CategoryBrowse({ categories }: Props) {
  if (categories.length === 0) return null;

  return (
    <section>
      <h2 className="mb-4">Browse by Category</h2>
      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <Link
            key={cat}
            href={`/search?genre=${encodeURIComponent(cat)}`}
            className="px-4 py-2 rounded-full bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-primary)] transition-colors"
          >
            {cat}
          </Link>
        ))}
      </div>
    </section>
  );
}
