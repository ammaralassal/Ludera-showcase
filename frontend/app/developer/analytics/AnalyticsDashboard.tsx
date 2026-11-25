"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";

import {
  formatCount,
  formatRate,
  formatWatchTime,
  type ClipAnalytics,
  type GameAnalytics,
  type StudioAnalytics,
} from "@/lib/clipAnalytics";
import { formatMoney, fundingPercent } from "@/lib/donationsApi";

export type DashboardState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: StudioAnalytics };

interface Props {
  state: DashboardState;
  onRetry?: () => void;
}

export type SortKey = "views" | "likes" | "watch_seconds" | "click_throughs" | "click_through_rate";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "views", label: "Views" },
  { key: "likes", label: "Likes" },
  { key: "watch_seconds", label: "Watch time" },
  { key: "click_throughs", label: "Clicks" },
  { key: "click_through_rate", label: "CTR" },
];

/** Labels and secondary text: a step brighter than --text-muted for AA contrast. */
const SUBTLE = "color-mix(in srgb, var(--text-muted) 55%, var(--text-primary))";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]";

const STATUS_LABELS: Record<string, string> = {
  pending_approval: "In review",
  rejected: "Rejected",
};

export function sortClips(clips: ClipAnalytics[], key: SortKey, dir: "asc" | "desc"): ClipAnalytics[] {
  const sign = dir === "desc" ? -1 : 1;
  return [...clips].sort((a, b) => {
    // Clips without a rate (no views) always sit at the bottom.
    const av = a[key] ?? -1;
    const bv = b[key] ?? -1;
    if (av !== bv) return (av - bv) * sign;
    return a.uploaded_at < b.uploaded_at ? 1 : a.uploaded_at > b.uploaded_at ? -1 : 0;
  });
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

function Stat({
  label,
  value,
  detail,
  lead,
}: {
  label: string;
  value: string;
  detail?: string;
  lead?: boolean;
}) {
  return (
    <div className={`min-w-0 px-5 py-4 ${lead ? "sm:col-span-2 lg:col-span-1" : ""}`}>
      <dt className="text-xs font-medium" style={{ color: SUBTLE }}>
        {label}
      </dt>
      <dd
        className={`mt-1 font-semibold tabular-nums text-[var(--text-primary)] ${
          lead ? "text-4xl" : "text-2xl"
        }`}
      >
        {value}
      </dd>
      {detail && (
        <dd className="mt-1 text-xs tabular-nums" style={{ color: SUBTLE }}>
          {detail}
        </dd>
      )}
    </div>
  );
}

function Totals({ data }: { data: StudioAnalytics }) {
  const t = data.totals;
  return (
    <section aria-labelledby="totals-heading">
      <h2 id="totals-heading" className="sr-only">
        Studio totals
      </h2>
      <dl className="card !p-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-[var(--bg-elevated)] lg:divide-x">
        <Stat lead label="Views" value={formatCount(t.views)} detail="All clips, all time" />
        <Stat label="Likes" value={formatCount(t.likes)} />
        <Stat label="Watch time" value={formatWatchTime(t.watch_seconds)} />
        <Stat
          label="Click-throughs"
          value={formatCount(t.click_throughs)}
          detail={
            t.click_through_rate === null ? "No views yet" : `${formatRate(t.click_through_rate)} of views`
          }
        />
        <Stat
          label="Clips"
          value={formatCount(t.clips)}
          detail={`${t.games} ${t.games === 1 ? "game" : "games"}`}
        />
      </dl>
    </section>
  );
}

function Thumbnail({ clip }: { clip: ClipAnalytics }) {
  return (
    <div
      aria-hidden="true"
      className="relative h-9 w-16 flex-none overflow-hidden rounded-md bg-black"
    >
      <video
        src={`${clip.playback_url}#t=0.5`}
        muted
        playsInline
        preload="metadata"
        tabIndex={-1}
        className="h-full w-full object-cover"
      />
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="white"
        className="absolute left-1/2 top-1/2 -translate-x-[40%] -translate-y-1/2 opacity-70"
      >
        <polygon points="5,3 19,12 5,21" />
      </svg>
    </div>
  );
}

function SortHeader({
  column,
  sortKey,
  sortDir,
  onSort,
}: {
  column: { key: SortKey; label: string };
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  onSort: (key: SortKey) => void;
}) {
  const active = column.key === sortKey;
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDir === "desc" ? "descending" : "ascending") : "none"}
      className="px-3 py-2 text-right font-medium whitespace-nowrap"
    >
      <button
        type="button"
        onClick={() => onSort(column.key)}
        className={`-mr-1 inline-flex items-center gap-1 rounded px-1 py-1 text-xs ${focusRing} ${
          active ? "text-[var(--text-primary)]" : ""
        }`}
        style={active ? undefined : { color: SUBTLE }}
      >
        <span aria-hidden="true" className={`w-3 text-[10px] ${active ? "" : "opacity-0"}`}>
          {sortDir === "desc" || !active ? "▼" : "▲"}
        </span>
        {column.label}
        {active && (
          <span className="sr-only">
            , sorted {sortDir === "desc" ? "high to low" : "low to high"}
          </span>
        )}
      </button>
    </th>
  );
}

function ViewsCell({ views, max }: { views: number; max: number }) {
  const pct = max > 0 ? Math.max(views > 0 ? 4 : 0, Math.round((views / max) * 100)) : 0;
  return (
    <td className="px-3 py-3 text-right tabular-nums">
      <div className="flex items-center justify-end gap-3">
        <div aria-hidden="true" className="hidden lg:block h-1 w-12 rounded-full bg-[var(--bg-elevated)]">
          <div
            className="h-1 rounded-full bg-[var(--accent-primary)]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="min-w-[3ch] font-medium text-[var(--text-primary)]">
          {formatCount(views)}
        </span>
      </div>
    </td>
  );
}

function ClipsTable({ clips }: { clips: ClipAnalytics[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("views");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const rows = useMemo(() => sortClips(clips, sortKey, sortDir), [clips, sortKey, sortDir]);
  const maxViews = useMemo(() => Math.max(0, ...clips.map((c) => c.views)), [clips]);

  const onSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortLabel = COLUMNS.find((c) => c.key === sortKey)?.label ?? "Views";

  return (
    <div
      role="region"
      aria-labelledby="clips-heading"
      tabIndex={0}
      className={`overflow-x-auto rounded-xl ${focusRing}`}
    >
      <table className="w-full min-w-[680px] border-collapse text-sm">
        <caption className="sr-only">
          Your clips, sorted by {sortLabel.toLowerCase()},{" "}
          {sortDir === "desc" ? "highest first" : "lowest first"}. Select a column header to sort.
        </caption>
        <thead>
          <tr className="border-b border-[var(--bg-elevated)] text-xs">
            <th scope="col" className="px-3 py-2 text-left font-medium" style={{ color: SUBTLE }}>
              Clip
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium" style={{ color: SUBTLE }}>
              Game
            </th>
            {COLUMNS.map((column) => (
              <SortHeader
                key={column.key}
                column={column}
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((clip) => (
            <tr
              key={clip.clip_id}
              className="border-b border-[var(--bg-elevated)] last:border-b-0"
            >
              <th scope="row" className="px-3 py-3 text-left font-normal">
                <div className="flex min-w-0 items-center gap-3">
                  <Thumbnail clip={clip} />
                  <div className="min-w-0">
                    <p className="max-w-[220px] truncate font-medium text-[var(--text-primary)]">
                      {clip.title}
                    </p>
                    <p className="text-xs tabular-nums" style={{ color: SUBTLE }}>
                      {new Date(clip.uploaded_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                      {STATUS_LABELS[clip.status] && (
                        <span className="ml-2 rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--accent-secondary)]">
                          {STATUS_LABELS[clip.status]}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              </th>
              <td className="px-3 py-3">
                <Link
                  href={`/game/${clip.game_id}`}
                  className={`block max-w-[150px] truncate rounded ${focusRing}`}
                >
                  {clip.game_title}
                </Link>
              </td>
              <ViewsCell views={clip.views} max={maxViews} />
              <td className="px-3 py-3 text-right tabular-nums">{formatCount(clip.likes)}</td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatWatchTime(clip.watch_seconds)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatCount(clip.click_throughs)}
              </td>
              <td
                className="px-3 py-3 text-right tabular-nums"
                title={clip.click_through_rate === null ? "No views yet" : undefined}
              >
                {clip.click_through_rate === null ? (
                  <>
                    <span aria-hidden="true" style={{ color: SUBTLE }}>
                      —
                    </span>
                    <span className="sr-only">No views yet</span>
                  </>
                ) : (
                  formatRate(clip.click_through_rate)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Phones: one card per clip instead of a wide table. Same order as the table's default. */
function ClipsList({ clips }: { clips: ClipAnalytics[] }) {
  const rows = useMemo(() => sortClips(clips, "views", "desc"), [clips]);
  const metrics = (clip: ClipAnalytics): [string, string][] => [
    ["Views", formatCount(clip.views)],
    ["Likes", formatCount(clip.likes)],
    ["Watch", formatWatchTime(clip.watch_seconds)],
    ["Clicks", formatCount(clip.click_throughs)],
    ["CTR", formatRate(clip.click_through_rate)],
  ];
  return (
    <ul className="flex flex-col">
      {rows.map((clip) => (
        <li
          key={clip.clip_id}
          className="border-b border-[var(--bg-elevated)] px-3 py-3 last:border-b-0"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Thumbnail clip={clip} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[var(--text-primary)]">{clip.title}</p>
              <p className="truncate text-xs" style={{ color: SUBTLE }}>
                <Link href={`/game/${clip.game_id}`} className={`rounded ${focusRing}`}>
                  {clip.game_title}
                </Link>
                {STATUS_LABELS[clip.status] && (
                  <span className="ml-2 text-[var(--accent-secondary)]">
                    {STATUS_LABELS[clip.status]}
                  </span>
                )}
              </p>
            </div>
          </div>
          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs tabular-nums">
            {metrics(clip).map(([label, value]) => (
              <div key={label}>
                <dt style={{ color: SUBTLE }}>
                  {label}
                </dt>
                <dd className="mt-0.5 whitespace-nowrap text-sm text-[var(--text-primary)]">{value}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

function GamesList({ games }: { games: GameAnalytics[] }) {
  if (games.length === 0) return null;
  return (
    <section aria-labelledby="games-heading" className="card !p-0">
      <h2 id="games-heading" className="!text-base px-5 pt-4 pb-2">
        By game
      </h2>
      <ul>
        {games.map((game) => (
          <li
            key={game.game_id}
            className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:gap-4 border-t border-[var(--bg-elevated)] px-5 py-3 text-sm"
          >
            <div className="min-w-0">
              <Link
                href={`/game/${game.game_id}`}
                className={`block truncate rounded font-medium ${focusRing}`}
              >
                {game.title}
              </Link>
              <p className="text-xs tabular-nums" style={{ color: SUBTLE }}>
                {game.clips} {game.clips === 1 ? "clip" : "clips"}
              </p>
            </div>
            <dl className="flex gap-6 sm:text-right tabular-nums">
              <div>
                <dt className="text-xs" style={{ color: SUBTLE }}>
                  Views
                </dt>
                <dd className="text-[var(--text-primary)]">{formatCount(game.views)}</dd>
              </div>
              <div>
                <dt className="text-xs" style={{ color: SUBTLE }}>
                  Likes
                </dt>
                <dd className="text-[var(--text-primary)]">{formatCount(game.likes)}</dd>
              </div>
              <div>
                <dt className="text-xs" style={{ color: SUBTLE }}>
                  Click-throughs
                </dt>
                <dd className="text-[var(--text-primary)]">{formatCount(game.click_throughs)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Donations({ data }: { data: StudioAnalytics }) {
  const t = data.totals;
  const funded = data.games.filter((g) => g.funding_goal_cents !== null || g.raised_cents > 0);
  return (
    <section aria-labelledby="donations-heading" className="card !p-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-4 pb-2">
        <h2 id="donations-heading" className="!text-base">
          Donations
        </h2>
        <p className="text-xs" style={{ color: SUBTLE }}>
          Stripe test mode. Completed donations only.
        </p>
      </div>
      <dl className="grid grid-cols-3 border-t border-[var(--bg-elevated)]">
        <Stat label="Raised" value={formatMoney(t.raised_cents)} />
        <Stat label="Donations" value={formatCount(t.donations)} />
        <Stat label="Backers" value={formatCount(t.donors)} />
      </dl>

      {funded.length === 0 ? (
        <p className="border-t border-[var(--bg-elevated)] px-5 py-4 text-sm" style={{ color: SUBTLE }}>
          No funding goals yet. Set one from a game&apos;s page so players can back it.
        </p>
      ) : (
        <ul aria-label="Funding by game">
          {funded.map((game) => {
            const pct = fundingPercent(game.raised_cents, game.funding_goal_cents);
            return (
              <li key={game.game_id} className="border-t border-[var(--bg-elevated)] px-5 py-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/game/${game.game_id}`} className={`truncate rounded font-medium ${focusRing}`}>
                    {game.title}
                  </Link>
                  <span className="tabular-nums" style={{ color: SUBTLE }}>
                    <span className="text-[var(--text-primary)]">{formatMoney(game.raised_cents)}</span>
                    {game.funding_goal_cents !== null && <> of {formatMoney(game.funding_goal_cents)}</>}
                    {" · "}
                    {game.donors} {game.donors === 1 ? "backer" : "backers"}
                  </span>
                </div>
                {game.funding_goal_cents !== null && (
                  <div
                    role="progressbar"
                    aria-label={`${game.title} funding`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    className="mt-2 h-1.5 w-full rounded-full bg-[var(--bg-elevated)]"
                  >
                    <div
                      className="h-1.5 rounded-full bg-[var(--accent-primary)]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {data.recent_donations.length > 0 && (
        <div className="border-t border-[var(--bg-elevated)] px-5 py-3">
          <h3 className="!mb-2 !text-xs font-medium" style={{ color: SUBTLE }}>
            Latest donations
          </h3>
          <ul aria-label="Latest donations" className="flex flex-col gap-1.5 text-sm">
            {data.recent_donations.map((d) => (
              <li key={d.donation_id} className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="min-w-0 truncate">
                  <span className="text-[var(--text-primary)]">{d.donor_username ?? "A former player"}</span>
                  <span style={{ color: SUBTLE }}> backed {d.game_title}</span>
                </span>
                <span className="tabular-nums text-[var(--text-primary)]">
                  {formatMoney(d.amount_cents)}
                  {d.completed_at && (
                    <span className="ml-2 text-xs" style={{ color: SUBTLE }}>
                      {new Date(d.completed_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function EmptyClips({ hasGames }: { hasGames: boolean }) {
  return (
    <div className="card flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-base font-medium text-[var(--text-primary)]">No clips yet</p>
      <p className="max-w-sm text-sm" style={{ color: SUBTLE }}>
        {hasGames
          ? "Upload a gameplay clip. Its views, likes, watch time and click-throughs show up here."
          : "Create a game, then upload a gameplay clip. Its numbers show up here."}
      </p>
      <Link
        href={hasGames ? "/developer/clips" : "/developer/games/create"}
        className={`btn btn-primary btn-sm mt-2 ${focusRing}`}
      >
        {hasGames ? "Upload a clip" : "Create a game"}
      </Link>
    </div>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only" role="status">
        Loading analytics…
      </span>
      <div aria-hidden="true" className="card !p-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="px-5 py-4">
            <div className="h-3 w-16 rounded bg-[var(--bg-elevated)]" />
            <div
              className={`mt-3 rounded bg-[var(--bg-elevated)] ${i === 0 ? "h-9 w-24" : "h-7 w-14"}`}
            />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="card !p-0">
        {[64, 48, 72, 56].map((w, i) => (
          <div
            key={i}
            className="flex items-center gap-3 border-b border-[var(--bg-elevated)] px-3 py-3 last:border-b-0"
          >
            <div className="h-9 w-16 rounded-md bg-[var(--bg-elevated)]" />
            <div className="h-3 rounded bg-[var(--bg-elevated)]" style={{ width: `${w * 3}px` }} />
            <div className="ml-auto h-3 w-40 rounded bg-[var(--bg-elevated)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Shell({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <main className="min-h-screen bg-[var(--bg-primary)] px-4 py-12">
      <div className="mx-auto flex max-w-5xl flex-col gap-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary)]">
              <span>Developer Portal</span>
              <span aria-hidden="true">›</span>
              <span>Analytics</span>
            </p>
            <h1 className="!mb-1">Studio analytics</h1>
            <p className="text-sm" style={{ color: SUBTLE }}>
              How players find your games through your clips, and how they back them. All-time numbers.
            </p>
          </div>
          {actions}
        </header>
        {children}
      </div>
    </main>
  );
}

// ─── Dashboard ───────────────────────────────────────────────────────────────

export default function AnalyticsDashboard({ state, onRetry }: Props) {
  const actions = (
    <div className="flex gap-2">
      {onRetry && state.status === "ready" && (
        <button type="button" onClick={onRetry} className={`btn btn-secondary btn-sm ${focusRing}`}>
          Refresh
        </button>
      )}
      <Link href="/developer/clips" className={`btn btn-secondary btn-sm ${focusRing}`}>
        Manage clips
      </Link>
    </div>
  );

  if (state.status === "loading") {
    return (
      <Shell actions={actions}>
        <Skeleton />
      </Shell>
    );
  }

  if (state.status === "error") {
    return (
      <Shell actions={actions}>
        <div role="alert" className="card flex flex-col items-center gap-3 py-12 text-center">
          <p className="text-base font-medium text-[var(--text-primary)]">
            Couldn&apos;t load your analytics
          </p>
          <p className="max-w-sm text-sm" style={{ color: SUBTLE }}>
            {state.message}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className={`btn btn-primary btn-sm mt-2 ${focusRing}`}
            >
              Try again
            </button>
          )}
        </div>
      </Shell>
    );
  }

  const { data } = state;
  return (
    <Shell actions={actions}>
      <Totals data={data} />
      <section aria-labelledby="clips-heading" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="clips-heading" className="!text-lg">
            Clips
          </h2>
          {data.clips.length > 0 && (
            <p className="text-xs" style={{ color: SUBTLE }}>
              CTR is click-throughs to the game page per view.
            </p>
          )}
        </div>
        {data.clips.length === 0 ? (
          <EmptyClips hasGames={data.games.length > 0} />
        ) : (
          <div className="card !p-2">
            <div className="hidden md:block">
              <ClipsTable clips={data.clips} />
            </div>
            <div className="md:hidden">
              <ClipsList clips={data.clips} />
            </div>
          </div>
        )}
      </section>
      <GamesList games={data.games} />
      <Donations data={data} />
    </Shell>
  );
}
