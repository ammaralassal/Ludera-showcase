"use client";

import { useEffect, useRef, useState } from "react";

import type { FeedTrace, TraceBucket, TraceGame, TraceStudio } from "../../../lib/videosApi";
import { useFlip } from "./useFlip";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const BUCKET_COLOR: Record<TraceBucket, string> = {
  followed_game: "var(--jev-follow)",
  saved: "var(--jev-follow)",
  followed_studio: "var(--jev-follow)",
  similar: "var(--jev-similar)",
  other: "var(--jev-other)",
};

/** One color per Jev level, lowest to highest */
const LEVEL_COLOR = ["#4a4444", "#7a7070", "var(--jev-similar)", "#5cb3ff", "var(--jev-follow)"];

const pct = (p: number) => `${Math.round(p * 100)}%`;

function secondsAgo(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 3) return "just now";
  if (s < 60) return `${s}s ago`;
  return `${Math.floor(s / 60)}m ago`;
}

// ─── Status strip ─────────────────────────────────────────────────────────────

function StatusStrip({
  trace,
  busy,
  onAskAgain,
}: {
  trace: FeedTrace | null;
  busy: boolean;
  onAskAgain: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const source = trace?.source;
  const label = busy
    ? "Asking Jev…"
    : source === "live"
      ? "Live decision"
      : source === "cached"
        ? "Cached decision"
        : source === "fallback"
          ? "Fallback: rules ranker"
          : "Newest first";
  const dotColor =
    source === "live" || busy
      ? "var(--jev-live)"
      : source === "fallback"
        ? "var(--jev-similar)"
        : "var(--text-muted)";

  return (
    <div className="rounded-xl border border-[var(--bg-elevated)] bg-[var(--bg-primary)] p-3">
      <div className="flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full ${source === "live" || busy ? "jev-live-dot" : ""}`}
          style={{ background: dotColor }}
        />
        <span className={`whitespace-nowrap text-sm font-medium ${busy ? "jev-shimmer" : ""}`}>
          {label}
        </span>
        {trace && !busy && (
          <span className="whitespace-nowrap text-xs text-[var(--text-muted)]">
            {secondsAgo(trace.generated_at, now)}
          </span>
        )}
        <button
          onClick={onAskAgain}
          disabled={busy}
          className="btn btn-secondary btn-sm ml-auto flex items-center gap-1.5 whitespace-nowrap !px-2.5 !py-1 text-xs"
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            className={busy ? "jev-spin" : ""}
            aria-hidden="true"
          >
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          Ask Jev again
        </button>
      </div>

      {trace && trace.latency_ms !== null && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            [`${trace.latency_ms} ms`, "latency"],
            [String(trace.decisions), "decisions"],
            [`$${(trace.cost_usd ?? 0).toFixed(5)}`, "cost"],
          ].map(([value, name]) => (
            <div key={name} className="rounded-lg bg-[var(--bg-secondary)] px-2.5 py-2">
              <div className="font-mono text-base leading-tight">{value}</div>
              <div className="text-[11px] text-[var(--text-muted)]">{name}</div>
            </div>
          ))}
        </div>
      )}

      {trace?.source === "cached" && !busy && (
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Same follows as a recent call, so Jev&apos;s earlier answer was reused.
        </p>
      )}
      {trace?.source === "fallback" && (
        <p className="mt-2 text-xs text-[var(--accent-secondary)]">
          Jev didn&apos;t answer ({trace.fallback_reason}). Ranked by follows, then newest.
        </p>
      )}
    </div>
  );
}

// ─── Follow toggles ───────────────────────────────────────────────────────────

function Chip({
  label,
  on,
  pending,
  onClick,
}: {
  label: string;
  on: boolean;
  pending: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={pending}
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs transition-colors"
      style={
        on
          ? {
              background: "color-mix(in srgb, var(--jev-follow) 18%, transparent)",
              color: "var(--jev-follow)",
              border: "1px solid color-mix(in srgb, var(--jev-follow) 45%, transparent)",
            }
          : {
              color: "var(--text-muted)",
              border: "1px dashed var(--bg-elevated)",
            }
      }
      aria-pressed={on}
    >
      <span className={pending ? "jev-spin inline-block" : ""} aria-hidden="true">
        {pending ? "◌" : on ? "✓" : "+"}
      </span>
      {label}
    </button>
  );
}

function FollowToggles({
  trace,
  pending,
  onToggleStudio,
  onToggleGame,
}: {
  trace: FeedTrace;
  pending: Set<string>;
  onToggleStudio: (studio: TraceStudio) => void;
  onToggleGame: (game: TraceGame) => void;
}) {
  const games = [...trace.games].sort((a, b) => a.title.localeCompare(b.title));
  return (
    <section className="space-y-2.5">
      <div className="text-xs font-medium text-[var(--text-muted)]">
        What @{trace.viewer_username ?? "viewer"} follows · tap to change
      </div>
      <div className="flex flex-wrap gap-1.5">
        {trace.studios.map((studio) => (
          <Chip
            key={studio.user_id}
            label={`@${studio.username}`}
            on={studio.followed}
            pending={pending.has(studio.user_id)}
            onClick={() => onToggleStudio(studio)}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {games.map((game) => (
          <Chip
            key={game.game_id}
            label={game.title}
            on={game.followed}
            pending={pending.has(game.game_id)}
            onClick={() => onToggleGame(game)}
          />
        ))}
      </div>
    </section>
  );
}

// ─── Ranking ──────────────────────────────────────────────────────────────────

function Move({ game }: { game: TraceGame }) {
  const delta = game.baseline_rank - game.rank;
  if (delta === 0) return <span className="text-[var(--text-muted)]">–</span>;
  return (
    <span style={{ color: delta > 0 ? "var(--jev-live)" : "var(--jev-down)" }}>
      {delta > 0 ? `↑${delta}` : `↓${-delta}`}
    </span>
  );
}

function Meter({
  value,
  max,
  color,
  threshold,
}: {
  value: number;
  max: number;
  color: string;
  threshold?: number;
}) {
  return (
    <div className="relative h-2 w-full rounded-full bg-[var(--bg-elevated)]">
      <div
        className="jev-bar-fill absolute inset-y-0 left-0 rounded-full"
        style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }}
      />
      {threshold !== undefined && (
        <div
          className="absolute -inset-y-1 w-0.5 rounded bg-[var(--text-primary)]"
          style={{ left: `${(threshold / max) * 100}%` }}
          title={`threshold ${threshold}`}
        />
      )}
    </div>
  );
}

function Verdict({ game, trace }: { game: TraceGame; trace: FeedTrace }) {
  if (game.bucket === "followed_game" || game.bucket === "followed_studio" || game.bucket === "saved") {
    const source = game.bucket === "saved" ? "save" : "follow";
    return (
      <p className="text-xs" style={{ color: "var(--jev-follow)" }}>
        Label comes from the {source} itself: &ldquo;{game.reason}&rdquo;
      </p>
    );
  }
  if (game.similar === null || game.score === null) return null;

  const minP = trace.similar_min_probability;
  const minS = trace.similar_min_score;
  const pOk = game.similar >= minP;
  const sOk = game.score >= minS;
  const checks = (
    <>
      similar {game.similar.toFixed(2)} {pOk ? "≥" : "<"} {minP.toFixed(2)}
      {" · "}
      score {game.score.toFixed(2)} {sOk ? "≥" : "<"} {minS.toFixed(2)}
    </>
  );
  return game.bucket === "similar" ? (
    <p className="text-xs" style={{ color: "var(--jev-similar)" }}>
      ✓ {checks} → &ldquo;{game.reason}&rdquo;
    </p>
  ) : (
    <p className="text-xs text-[var(--text-muted)]">
      ✗ {checks} → no label, placed by score alone
    </p>
  );
}

function GameDetail({ game, trace }: { game: TraceGame; trace: FeedTrace }) {
  const levels = game.level_probabilities;
  const top = levels
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p - a.p)
    .slice(0, 2)
    .filter((l) => l.p >= 0.05);
  const closest = Object.entries(game.closest_probabilities).sort((a, b) => b[1] - a[1]);

  return (
    <div className="mt-2.5 space-y-3 border-t border-[var(--bg-elevated)] pt-2.5">
      {levels.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-[var(--text-muted)]">Where Jev placed it</div>
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            {levels.map((p, i) => (
              <div
                key={i}
                className="jev-bar-fill h-full"
                style={{ width: `${p * 100}%`, background: LEVEL_COLOR[i] }}
                title={`${trace.level_names[i]} ${pct(p)}`}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3 text-xs">
            {top.map(({ p, i }) => (
              <span key={i} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm" style={{ background: LEVEL_COLOR[i] }} />
                {trace.level_names[i]} <span className="font-mono">{pct(p)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {game.similar !== null && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
            <span>Similar in theme, setting or genre?</span>
            <span className="font-mono text-[var(--text-primary)]">{game.similar.toFixed(2)}</span>
          </div>
          <Meter
            value={game.similar}
            max={1}
            color={game.similar >= trace.similar_min_probability ? "var(--jev-similar)" : "var(--jev-other)"}
            threshold={trace.similar_min_probability}
          />
        </div>
      )}

      {closest.length > 0 && (
        <div className="space-y-1">
          <div className="text-[11px] text-[var(--text-muted)]">Closest to</div>
          {closest.map(([title, p]) => (
            <div key={title} className="grid grid-cols-[110px_1fr_36px] items-center gap-2 text-xs">
              <span className="truncate">{title}</span>
              <Meter value={p} max={1} color={title === game.closest ? "var(--jev-similar)" : "var(--jev-other)"} />
              <span className="text-right font-mono">{pct(p)}</span>
            </div>
          ))}
        </div>
      )}

      <Verdict game={game} trace={trace} />
    </div>
  );
}

function Ranking({ trace }: { trace: FeedTrace }) {
  const listRef = useRef<HTMLOListElement>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const jevRanked = trace.ranker === "jev";

  // Open the most interesting decision by default: Jev's first "similar"
  // pick, else the top game Jev placed on its own (usually a near miss).
  const defaultOpen =
    (
      trace.games.find((g) => g.bucket === "similar") ??
      trace.games.find((g) => g.bucket === "other" && g.score !== null)
    )?.game_id ?? null;
  const openId = expanded ?? defaultOpen;

  useFlip(listRef, trace.games.map((g) => g.game_id).join());

  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between">
        <div className="text-xs font-medium text-[var(--text-muted)]">
          {jevRanked ? "Jev's ranking" : trace.ranker === "rules" ? "Rules ranking" : "Newest first"}
        </div>
        <span className="text-[11px] text-[var(--text-muted)]">score 0–4 · move vs newest</span>
      </div>
      <ol ref={listRef} className="space-y-1">
        {trace.games.map((game) => {
          const open = openId === game.game_id;
          return (
            <li
              key={game.game_id}
              data-flip-id={game.game_id}
              className="rounded-lg border px-2.5 py-2"
              style={{
                borderColor: open ? BUCKET_COLOR[game.bucket] : "var(--bg-elevated)",
                background: open ? "var(--bg-primary)" : "transparent",
              }}
            >
              <button
                className="grid w-full grid-cols-[18px_minmax(0,1fr)_96px_30px] items-center gap-2 text-left"
                onClick={() => setExpanded(open ? "" : game.game_id)}
                aria-expanded={open}
                aria-label={`${game.rank}. ${game.title}${game.reason ? `, ${game.reason}` : ""}`}
              >
                <span className="font-mono text-xs text-[var(--text-muted)]">{game.rank}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm">{game.title}</span>
                  <span className="block truncate text-[11px] text-[var(--text-muted)]">
                    {game.reason ?? `@${game.developer_username}`}
                  </span>
                </span>
                {game.score !== null ? (
                  <span className="flex items-center gap-1.5">
                    <Meter value={game.score} max={4} color={BUCKET_COLOR[game.bucket]} />
                    <span className="w-7 text-right font-mono text-[11px]">{game.score.toFixed(1)}</span>
                  </span>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {game.bucket === "other" ? "by date" : game.bucket === "saved" ? "saved" : "follow"}
                  </span>
                )}
                <span className="text-right font-mono text-xs">
                  <Move game={game} />
                </span>
              </button>
              {open && jevRanked && <GameDetail game={game} trace={trace} />}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11px] text-[var(--text-muted)]">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm" style={{ background: "var(--jev-follow)" }} /> you follow it
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm" style={{ background: "var(--jev-similar)" }} /> Jev: similar
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm" style={{ background: "var(--jev-other)" }} /> ranked by score
        </span>
      </div>
    </section>
  );
}

// ─── Drawer ───────────────────────────────────────────────────────────────────

export default function JevDrawer({
  open,
  trace,
  busy,
  error,
  hasViewer,
  pending,
  onClose,
  onAskAgain,
  onToggleStudio,
  onToggleGame,
}: {
  open: boolean;
  trace: FeedTrace | null;
  busy: boolean;
  error: string | null;
  hasViewer: boolean;
  pending: Set<string>;
  onClose: () => void;
  onAskAgain: () => void;
  onToggleStudio: (studio: TraceStudio) => void;
  onToggleGame: (game: TraceGame) => void;
}) {
  return (
    <aside
      className={`jev-drawer fixed bottom-0 right-0 top-[57px] z-40 flex w-[var(--jev-drawer-width)] max-w-full flex-col border-l border-[var(--bg-elevated)] bg-[var(--bg-secondary)] ${open ? "jev-open" : ""}`}
      aria-hidden={!open}
      aria-label="How Jev ranked this feed"
    >
      <div className="flex items-center gap-2 border-b border-[var(--bg-elevated)] px-4 py-3">
        <span
          className="flex h-7 w-7 items-center justify-center rounded-lg text-sm"
          style={{ background: "color-mix(in srgb, var(--jev-similar) 18%, transparent)", color: "var(--jev-similar)" }}
          aria-hidden="true"
        >
          ✦
        </span>
        <div className="min-w-0">
          <div className="text-sm font-medium leading-tight">How Jev ranked this feed</div>
          <div className="truncate text-[11px] text-[var(--text-muted)]">
            {trace?.model ?? "TypeSafe Jev"} · typed decisions, not text
          </div>
        </div>
        <button
          onClick={onClose}
          className="ml-auto rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          aria-label="Close"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {!hasViewer ? (
          <p className="text-sm text-[var(--text-muted)]">
            No viewer is set. Set <code>localStorage.currentUserId</code> to the demo viewer UUID the
            backend prints on startup, then reload.
          </p>
        ) : (
          <>
            <StatusStrip trace={trace} busy={busy} onAskAgain={onAskAgain} />
            {error && <p className="text-xs text-[var(--jev-down)]">{error}</p>}
            {trace && (
              <FollowToggles
                trace={trace}
                pending={pending}
                onToggleStudio={onToggleStudio}
                onToggleGame={onToggleGame}
              />
            )}
            {trace && trace.source === "recency" && (
              <p className="text-sm text-[var(--text-muted)]">
                Follow a studio or a game above and Jev will rank this feed.
              </p>
            )}
            {trace && trace.games.length > 0 && <Ranking trace={trace} />}
          </>
        )}
      </div>
    </aside>
  );
}
