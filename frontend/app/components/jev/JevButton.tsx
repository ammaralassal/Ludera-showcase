"use client";

import type { FeedTrace } from "../../../lib/videosApi";

/** Floating toggle for the Jev drawer. The dot shows how the feed was ranked. */
export default function JevButton({
  trace,
  busy,
  onClick,
}: {
  trace: FeedTrace | null;
  busy: boolean;
  onClick: () => void;
}) {
  const live = busy || trace?.source === "live" || trace?.source === "cached";
  return (
    <button
      onClick={onClick}
      className="fixed bottom-20 right-6 z-40 flex items-center gap-2 rounded-full border border-[var(--bg-elevated)] bg-[var(--bg-secondary)] px-4 py-2 text-sm shadow-lg transition-colors hover:border-[var(--accent-secondary)]"
      aria-label="Show how Jev ranked this feed"
    >
      <span style={{ color: "var(--jev-similar)" }} aria-hidden="true">
        ✦
      </span>
      Jev
      <span
        className={`h-2 w-2 rounded-full ${busy ? "jev-live-dot" : ""}`}
        style={{ background: live ? "var(--jev-live)" : "var(--text-muted)" }}
      />
    </button>
  );
}
