"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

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

/** Secondary text: a step brighter than --text-muted so small copy stays readable. */
const SUBTLE = "color-mix(in srgb, var(--text-muted) 55%, var(--text-primary))";

/*
 * globals.css styles bare input, label and h3 elements outside any cascade layer,
 * so they beat Tailwind utilities. Classes that must win over those base styles
 * carry the `!` modifier.
 */
const FIELD =
  "flex items-center rounded-lg border border-[var(--bg-elevated)] bg-[var(--bg-primary)] transition-colors duration-150 focus-within:border-[var(--accent-primary)] has-[input[aria-invalid=true]]:border-destructive";
const FIELD_INPUT =
  "!w-full min-w-0 !rounded-none !border-0 !bg-transparent !py-2.5 !pl-1.5 !pr-3 !text-base font-semibold tabular-nums !text-[var(--text-primary)] !outline-none disabled:opacity-60";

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
      className="rounded-xl border border-[var(--bg-elevated)] bg-[var(--bg-secondary)] px-5 py-[18px]"
    >
      <h3
        id={`funding-${gameId}`}
        className="!m-0 !mb-3.5 !text-xs !font-bold uppercase tracking-[0.1em] !text-[var(--text-muted)]"
      >
        Funding
      </h3>

      {notice && <NoticeLine notice={notice} onDismiss={() => setNotice(null)} />}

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

function NoticeLine({ notice, onDismiss }: { notice: NonNullable<Notice>; onDismiss: () => void }) {
  const iconColor =
    notice.tone === "ok"
      ? "text-emerald-400"
      : notice.tone === "error"
        ? "text-destructive"
        : "text-[var(--text-muted)]";
  return (
    <div
      role={notice.tone === "error" ? "alert" : "status"}
      className="mb-4 flex items-start gap-2 border-b border-[var(--bg-elevated)] pb-3.5 text-[0.8125rem] leading-snug text-[var(--text-primary)] transition-[opacity,transform] duration-200 ease-out starting:-translate-y-1 starting:opacity-0 motion-reduce:starting:translate-y-0"
    >
      <span aria-hidden="true" className={`mt-px shrink-0 ${iconColor}`}>
        {notice.tone === "ok" ? <CheckIcon /> : <InfoIcon />}
      </span>
      <p className="m-0 flex-1">{notice.text}</p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="-m-1 shrink-0 rounded p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
      >
        <CloseIcon />
      </button>
    </div>
  );
}

function Progress({ funding }: { funding: FundingSummary }) {
  const goal = funding.goal_cents ?? 0;
  const pct = fundingPercent(funding.raised_cents, goal);

  // Start empty and fill on mount, then ease between values when the total changes.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(pct));
    return () => cancelAnimationFrame(frame);
  }, [pct]);

  // clip-path keeps the rounded end intact at any width and stays off the layout path.
  // A started goal always shows at least a sliver.
  const fill = shown > 0 ? `max(${shown}%, 6px)` : "0px";

  return (
    <div className="mb-4">
      <p className="m-0 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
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
        className="mt-2.5 h-1.5 w-full rounded-full bg-[var(--bg-elevated)]"
      >
        <div
          className="h-full rounded-full bg-[var(--accent-primary)] transition-[clip-path] duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
          style={{ clipPath: `inset(0 calc(100% - ${fill}) 0 0 round 9999px)` }}
        />
      </div>
      <p className="m-0 mt-2 flex justify-between text-xs tabular-nums" style={{ color: SUBTLE }}>
        <span>{pct}% funded</span>
        <span>
          {funding.donors} {funding.donors === 1 ? "backer" : "backers"}
        </span>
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
  const errorId = useId();
  const [amount, setAmount] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!funding.donations_enabled) {
    return (
      <div>
        <button
          type="button"
          disabled
          className="btn w-full cursor-not-allowed !py-2.5 text-sm"
          style={{ background: "var(--bg-elevated)", color: "var(--text-muted)" }}
        >
          Donate
        </button>
        <p className="m-0 mt-2 text-xs" style={{ color: SUBTLE }}>
          Donations are not available right now.
        </p>
      </div>
    );
  }

  if (!signedIn) {
    return (
      <Link href="/login" className="btn btn-primary w-full !py-2.5 text-sm">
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
      <div className={`${FIELD} flex-col !items-stretch`}>
        <label htmlFor={inputId} className="sr-only">
          Donation amount in dollars
        </label>
        <div className="flex items-center pl-3">
          <span aria-hidden="true" className="text-base" style={{ color: SUBTLE }}>
            $
          </span>
          <input
            id={inputId}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            disabled={busy}
            onChange={(e) => {
              setAmount(e.target.value);
              setError(null);
            }}
            aria-invalid={error !== null}
            aria-describedby={error ? errorId : undefined}
            className={FIELD_INPUT}
          />
        </div>
        <div
          role="group"
          aria-label="Quick amounts"
          className="grid grid-cols-3 gap-1 border-t border-[var(--bg-elevated)] p-1"
        >
          {PRESETS_CENTS.map((preset) => {
            const active = cents === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={active}
                disabled={busy}
                onClick={() => {
                  setAmount(String(preset / 100));
                  setError(null);
                }}
                className={`rounded-md py-1.5 text-[0.8125rem] tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] disabled:cursor-not-allowed ${
                  active
                    ? "bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)]"
                    : "hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
                }`}
                style={active ? undefined : { color: SUBTLE }}
              >
                {formatMoney(preset)}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p id={errorId} role="alert" className="m-0 mt-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        aria-busy={busy}
        className="btn btn-primary mt-3 w-full gap-2 !py-2.5 text-sm font-semibold disabled:cursor-progress disabled:opacity-80"
      >
        {busy && <Spinner />}
        {busy ? "Opening checkout…" : cents ? `Donate ${formatMoney(cents)}` : "Donate"}
      </button>

      <p className="m-0 mt-2.5 text-center text-[0.6875rem] leading-relaxed text-[var(--text-muted)]">
        <span className="block">Test mode · no real charges</span>
        <span className="block tabular-nums">Card 4242 4242 4242 4242</span>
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
  const errorId = useId();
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
          <p className="m-0 mb-3.5 text-[0.8125rem] leading-relaxed" style={{ color: SUBTLE }}>
            Set a funding goal so players can back your game.
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            setValue(hasGoal ? String((funding.goal_cents ?? 0) / 100) : "");
            setError(null);
            setEditing(true);
          }}
          className="btn btn-secondary w-full !py-2.5 text-sm"
        >
          {hasGoal ? "Edit goal" : "Set a funding goal"}
        </button>
        {!funding.donations_enabled && (
          <Hint>Donations are off on this server (no Stripe test key), so players can&apos;t donate yet.</Hint>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <label
        htmlFor={inputId}
        className="!mb-1.5 !text-xs"
        style={{ color: SUBTLE }}
      >
        Goal in dollars
      </label>
      <div className={FIELD}>
        <span aria-hidden="true" className="pl-3 text-base" style={{ color: SUBTLE }}>
          $
        </span>
        <input
          id={inputId}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          disabled={busy}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          placeholder="5,000"
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          className={FIELD_INPUT}
          autoFocus
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="m-0 mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="btn btn-primary flex-1 gap-2 !py-2.5 text-sm font-semibold disabled:cursor-progress disabled:opacity-80"
        >
          {busy && <Spinner />}
          {busy ? "Saving…" : "Save goal"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setEditing(false)}
          className="btn btn-secondary !px-4 !py-2.5 text-sm disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
      {hasGoal && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void save(null)}
          className="mt-2.5 w-full rounded py-1 text-xs transition-colors hover:text-destructive focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] disabled:opacity-60"
          style={{ color: "var(--text-muted)" }}
        >
          Remove goal
        </button>
      )}
    </form>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 mt-2.5 text-[0.6875rem] leading-relaxed text-[var(--text-muted)]">{children}</p>
  );
}

function Spinner() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-3.5 animate-spin motion-reduce:animate-none"
      fill="none"
    >
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
      <path d="M14.5 8a6.5 6.5 0 0 0-6.5-6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="m5 8.2 2 2 4-4.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 7.2V11M8 5v.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="none">
      <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
