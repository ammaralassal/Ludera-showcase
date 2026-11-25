"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";

import {
  confirmDonation,
  formatMoney,
  fundingPercent,
  getFunding,
  MAX_DONATION_CENTS,
  MIN_DONATION_CENTS,
  parseDollars,
  setFundingGoal,
  startDonation,
  type FundingSummary,
} from "../../lib/donationsApi";

const PRESETS_CENTS = [500, 1_000, 2_500];

const SUBTLE = "color-mix(in srgb, var(--text-muted) 55%, var(--text-primary))";

interface FundingCardProps {
  gameId: string;
  isOwner: boolean;
  currentUserId: string | null;
  /** From the URL after Stripe Checkout: ?donation=success|cancelled&session_id=... */
  returnStatus?: string | null;
  returnSessionId?: string | null;
  /** Called after the return URL was handled, so the page can drop the query string. */
  onReturnHandled?: () => void;
}

type Notice = { tone: "ok" | "info" | "error"; text: string } | null;

/** Funding goal, progress and the donate form on the game page (CAP-53). */
export default function FundingCard({
  gameId,
  isOwner,
  currentUserId,
  returnStatus,
  returnSessionId,
  onReturnHandled,
}: FundingCardProps) {
  const [funding, setFunding] = useState<FundingSummary | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const handledReturn = useRef(false);

  const load = useCallback(async () => {
    try {
      setFunding(await getFunding(gameId));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [gameId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Coming back from Stripe Checkout.
  useEffect(() => {
    if (handledReturn.current || !returnStatus) return;
    if (returnStatus === "cancelled") {
      handledReturn.current = true;
      setNotice({ tone: "info", text: "Donation cancelled. You were not charged." });
      onReturnHandled?.();
      return;
    }
    if (returnStatus !== "success" || !returnSessionId || !currentUserId) return;
    handledReturn.current = true;
    confirmDonation(returnSessionId)
      .then((result) => {
        setNotice(
          result.status === "completed"
            ? { tone: "ok", text: `Thank you! Your ${formatMoney(result.amount_cents)} donation was received.` }
            : { tone: "info", text: "Your payment is still processing. The total updates once it clears." },
        );
        return load();
      })
      .catch((err: Error) => setNotice({ tone: "error", text: err.message }))
      .finally(() => onReturnHandled?.());
  }, [returnStatus, returnSessionId, currentUserId, load, onReturnHandled]);

  if (loadError || !funding) return null;
  if (funding.goal_cents === null && !isOwner) return null;

  return (
    <section
      aria-labelledby={`funding-${gameId}`}
      className="rounded-xl border border-[var(--bg-elevated)] bg-[var(--bg-secondary)] px-[18px] py-4"
    >
      <h3
        id={`funding-${gameId}`}
        className="!mb-3 !text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]"
      >
        Funding
      </h3>

      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className="mb-3 rounded-md px-3 py-2 text-[0.8125rem]"
          style={{
            background:
              notice.tone === "ok"
                ? "rgba(34,197,94,0.12)"
                : notice.tone === "error"
                  ? "rgba(239,68,68,0.12)"
                  : "var(--bg-elevated)",
            color: "var(--text-primary)",
          }}
        >
          {notice.text}
        </p>
      )}

      {funding.goal_cents !== null && <Progress funding={funding} />}

      {isOwner ? (
        <GoalEditor
          gameId={gameId}
          funding={funding}
          onSaved={(next) => {
            setFunding(next);
            setNotice(null);
          }}
        />
      ) : (
        <DonateForm gameId={gameId} funding={funding} signedIn={currentUserId !== null} />
      )}
    </section>
  );
}

function Progress({ funding }: { funding: FundingSummary }) {
  const goal = funding.goal_cents ?? 0;
  const pct = fundingPercent(funding.raised_cents, goal);
  return (
    <div className="mb-3">
      <p className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        <span className="text-xl font-semibold text-[var(--text-primary)]">
          {formatMoney(funding.raised_cents, funding.currency)}
        </span>
        <span className="text-[0.8125rem]" style={{ color: SUBTLE }}>
          raised of {formatMoney(goal, funding.currency)} goal
        </span>
      </p>
      <div
        role="progressbar"
        aria-label="Funding progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct}% of the goal raised`}
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"
      >
        <div
          className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs tabular-nums" style={{ color: SUBTLE }}>
        {pct}% · {funding.donors} {funding.donors === 1 ? "backer" : "backers"}
      </p>
    </div>
  );
}

function DonateForm({
  gameId,
  funding,
  signedIn,
}: {
  gameId: string;
  funding: FundingSummary;
  signedIn: boolean;
}) {
  const inputId = useId();
  const [amount, setAmount] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!funding.donations_enabled) {
    return (
      <div>
        <button type="button" disabled className="btn btn-primary w-full text-sm opacity-50">
          Donate
        </button>
        <p className="mt-2 text-xs" style={{ color: SUBTLE }}>
          Donations are not available right now.
        </p>
      </div>
    );
  }

  if (!signedIn) {
    return (
      <Link href="/login" className="btn btn-primary w-full text-sm">
        Sign in to donate
      </Link>
    );
  }

  const cents = parseDollars(amount);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (cents === null || cents < MIN_DONATION_CENTS || cents > MAX_DONATION_CENTS) {
      setError(
        `Enter an amount from ${formatMoney(MIN_DONATION_CENTS)} to ${formatMoney(MAX_DONATION_CENTS)}.`,
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      window.location.assign(await startDonation(gameId, cents));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="mb-2 grid grid-cols-3 gap-2" role="group" aria-label="Quick amounts">
        {PRESETS_CENTS.map((preset) => {
          const active = cents === preset;
          return (
            <button
              key={preset}
              type="button"
              aria-pressed={active}
              onClick={() => setAmount(String(preset / 100))}
              className="rounded-md border px-2 py-1.5 text-[0.8125rem] tabular-nums transition-colors"
              style={{
                borderColor: active ? "var(--accent-primary)" : "var(--bg-elevated)",
                color: active ? "var(--text-primary)" : SUBTLE,
              }}
            >
              {formatMoney(preset)}
            </button>
          );
        })}
      </div>
      <label htmlFor={inputId} className="sr-only">
        Donation amount in dollars
      </label>
      <div className="mb-2 flex items-center rounded-md border border-[var(--bg-elevated)] bg-[var(--bg-primary)] px-3 focus-within:border-[var(--accent-primary)]">
        <span aria-hidden="true" style={{ color: SUBTLE }}>
          $
        </span>
        <input
          id={inputId}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-invalid={error !== null}
          className="w-full !border-0 bg-transparent px-1.5 py-1.5 text-sm tabular-nums !outline-none"
        />
      </div>
      {error && (
        <p role="alert" className="mb-2 text-xs text-red-400">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="btn btn-primary w-full text-sm">
        {busy ? "Opening checkout…" : cents ? `Donate ${formatMoney(cents)}` : "Donate"}
      </button>
      <p className="mt-2 text-xs leading-relaxed" style={{ color: SUBTLE }}>
        Test mode. No real money moves. Use card 4242 4242 4242 4242.
      </p>
    </form>
  );
}

function GoalEditor({
  gameId,
  funding,
  onSaved,
}: {
  gameId: string;
  funding: FundingSummary;
  onSaved: (next: FundingSummary) => void;
}) {
  const inputId = useId();
  const hasGoal = funding.goal_cents !== null;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(hasGoal ? String((funding.goal_cents ?? 0) / 100) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (goal: number | null) => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await setFundingGoal(gameId, goal));
      setEditing(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cents = parseDollars(value);
    if (cents === null || cents < MIN_DONATION_CENTS) {
      setError(`Enter a goal of at least ${formatMoney(MIN_DONATION_CENTS)}.`);
      return;
    }
    void save(cents);
  };

  if (!editing) {
    return (
      <div>
        {!hasGoal && (
          <p className="mb-3 text-[0.8125rem] leading-relaxed" style={{ color: SUBTLE }}>
            Set a funding goal so players can back your game.
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            setValue(hasGoal ? String((funding.goal_cents ?? 0) / 100) : "");
            setEditing(true);
          }}
          className="btn btn-secondary w-full text-sm"
        >
          {hasGoal ? "Edit goal" : "Set a funding goal"}
        </button>
        {!funding.donations_enabled && (
          <p className="mt-2 text-xs" style={{ color: SUBTLE }}>
            Donations are off on this server (no Stripe test key), so players can&apos;t donate yet.
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor={inputId} className="mb-1.5 block text-xs" style={{ color: SUBTLE }}>
        Goal in dollars
      </label>
      <div className="mb-2 flex items-center rounded-md border border-[var(--bg-elevated)] bg-[var(--bg-primary)] px-3 focus-within:border-[var(--accent-primary)]">
        <span aria-hidden="true" style={{ color: SUBTLE }}>
          $
        </span>
        <input
          id={inputId}
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="5000"
          aria-invalid={error !== null}
          className="w-full !border-0 bg-transparent px-1.5 py-1.5 text-sm tabular-nums !outline-none"
          autoFocus
        />
      </div>
      {error && (
        <p role="alert" className="mb-2 text-xs text-red-400">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn btn-primary flex-1 text-sm">
          {busy ? "Saving…" : "Save goal"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setEditing(false)}
          className="btn btn-secondary text-sm"
        >
          Cancel
        </button>
      </div>
      {hasGoal && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void save(null)}
          className="mt-2 w-full text-xs underline-offset-2 hover:underline"
          style={{ color: SUBTLE }}
        >
          Remove goal
        </button>
      )}
    </form>
  );
}
