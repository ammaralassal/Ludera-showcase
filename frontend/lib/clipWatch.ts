const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** Playback seconds between beacons. Pause, ended, and unmount also flush. */
export const WATCH_FLUSH_SECONDS = 5;

const USER_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type WatchReporter = (clipId: string, watchedSeconds: number) => void;

export function reportClipWatch(clipId: string, watchedSeconds: number): void {
  if (!clipId || !(watchedSeconds > 0) || !Number.isFinite(watchedSeconds)) return;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    const userId = window.localStorage.getItem("currentUserId");
    if (userId && USER_ID_RE.test(userId)) headers["X-User-Id"] = userId;
  } catch {
    // Storage can throw in private mode. The view still counts as anonymous.
  }

  const url = `${API_BASE}/videos/${encodeURIComponent(clipId)}/watch`;
  const body = JSON.stringify({ watched_seconds: watchedSeconds });
  try {
    // keepalive so the header survives a page unload. sendBeacon cannot set it.
    void fetch(url, { method: "POST", headers, body, keepalive: true }).catch(() => {});
  } catch {
    // fetch missing or throwing must not stop playback.
  }
}

export function createWatchSession(clipId: string, report: WatchReporter = reportClipWatch) {
  let lastTime: number | null = null;
  let unsent = 0;

  const flush = () => {
    if (!(unsent > 0)) return;
    const seconds = unsent;
    unsent = 0;
    try {
      report(clipId, seconds);
    } catch {
      // A reporter that throws must not stop playback.
    }
  };

  const onTimeUpdate = (currentTime: number) => {
    if (!Number.isFinite(currentTime)) return;
    if (lastTime === null) {
      lastTime = currentTime;
      return;
    }
    const delta = currentTime - lastTime;
    lastTime = currentTime;
    // A gap longer than one beacon interval is a seek, not playback.
    if (delta <= 0 || delta > WATCH_FLUSH_SECONDS) {
      if (delta < 0) flush();
      return;
    }
    unsent += delta;
    if (unsent >= WATCH_FLUSH_SECONDS) flush();
  };

  return { onTimeUpdate, onPause: flush, onEnded: flush, flush };
}

export function attachClipWatch(video: HTMLVideoElement, clipId: string): () => void {
  const session = createWatchSession(clipId);
  session.onTimeUpdate(video.currentTime);

  const onTimeUpdate = () => session.onTimeUpdate(video.currentTime);
  const onPause = () => session.onPause();
  const onEnded = () => session.onEnded();
  const onPageHide = () => session.flush();

  video.addEventListener("timeupdate", onTimeUpdate);
  video.addEventListener("pause", onPause);
  video.addEventListener("ended", onEnded);
  window.addEventListener("pagehide", onPageHide);

  return () => {
    video.removeEventListener("timeupdate", onTimeUpdate);
    video.removeEventListener("pause", onPause);
    video.removeEventListener("ended", onEnded);
    window.removeEventListener("pagehide", onPageHide);
    session.flush();
  };
}
