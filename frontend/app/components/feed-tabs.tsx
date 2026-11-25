"use client";

export type FeedTab = "for-you" | "following";

/** Read the tab from the `?tab=` query value; anything unknown is the main feed. */
export function parseFeedTab(value: string | null): FeedTab {
  return value === "following" ? "following" : "for-you";
}

const TABS: { id: FeedTab; label: string }[] = [
  { id: "for-you", label: "For you" },
  { id: "following", label: "Following" },
];

/**
 * "For you" (the ranked main feed) and "Following" (newest from followed
 * developers). The selected tab keeps the same font weight so labels never shift.
 */
export default function FeedTabs({
  active,
  onSelect,
  compact = false,
}: {
  active: FeedTab;
  onSelect: (tab: FeedTab) => void;
  compact?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label="Feed"
      className="flex gap-1 border-b border-[var(--bg-elevated)]"
    >
      {TABS.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`feed-tab-${tab.id}`}
            aria-selected={selected}
            onClick={() => onSelect(tab.id)}
            className={`-mb-px min-h-11 border-b-2 bg-transparent px-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${
              compact ? "text-sm" : "text-base"
            } ${
              selected
                ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
            style={{ transition: "color 150ms ease, border-color 150ms ease" }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
