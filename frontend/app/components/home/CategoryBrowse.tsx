interface Props {
  categories: string[];
}

export default function CategoryBrowse({ categories }: Props) {
  if (categories.length === 0) return null;

  return (
    <section>
      <h2 className="mb-4">Browse by Category</h2>
      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <span
            key={cat}
            title="Category filtering coming soon"
            className="px-4 py-2 rounded-full bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)] cursor-default opacity-90 select-none"
          >
            {cat}
          </span>
        ))}
      </div>
    </section>
  );
}
