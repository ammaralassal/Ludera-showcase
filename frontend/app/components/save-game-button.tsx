"use client";

import { useEffect, useState } from "react";

import {
  getSaveStatus,
  NotSignedInError,
  saveGame,
  unsaveGame,
} from "../../lib/libraryApi";

interface SaveGameButtonProps {
  gameId: string;
  currentUserId: string | null;
  className?: string;
}

/** Toggle this game in the signed-in player's library. */
export default function SaveGameButton({
  gameId,
  currentUserId,
  className,
}: SaveGameButtonProps) {
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(Boolean(currentUserId));
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUserId) {
      setSaved(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getSaveStatus(gameId, currentUserId)
      .then((isSaved) => {
        if (!cancelled) setSaved(isSaved);
      })
      .catch(() => {
        if (!cancelled) setSaved(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gameId, currentUserId]);

  async function toggle() {
    if (!currentUserId) {
      setPrompt("Sign in to save this game.");
      return;
    }
    if (busy || loading) return;
    const next = !saved;
    setPrompt(null);
    setSaved(next);
    setBusy(true);
    try {
      if (next) await saveGame(gameId, currentUserId);
      else await unsaveGame(gameId, currentUserId);
    } catch (error) {
      setSaved(!next);
      setPrompt(
        error instanceof NotSignedInError
          ? "Sign in to save this game."
          : "Couldn't update your library. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  const label = loading ? "…" : saved ? "Saved" : "Save";

  return (
    <span className={`inline-flex flex-col items-stretch gap-1 ${className ?? ""}`}>
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={loading || busy}
        aria-pressed={saved}
        className={`btn btn-sm ${saved ? "btn-primary" : "btn-secondary"}`}
      >
        {label}
      </button>
      {prompt && (
        <span role="status" className="text-xs text-[var(--text-muted)]">
          {prompt}
        </span>
      )}
    </span>
  );
}
