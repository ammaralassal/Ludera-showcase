/**
 * Decides how a game's demo_url is shown: played in the page, sent to a
 * store, opened as some other site, or not shown at all.
 *
 * Only URLs that are clearly a playable web build are embedded. Anything
 * else is a link, so a store page never looks like an in-app demo.
 */

export type DemoSource =
  | { kind: "none" }
  /** Playable in an iframe. `sameOrigin` is true for builds checked in under /demos/. */
  | { kind: "embed"; src: string; sameOrigin: boolean }
  /** A store page: the button says "Play on <store>". */
  | { kind: "store"; store: "Steam" | "itch.io"; href: string }
  /** Some other site; opens in a new tab. */
  | { kind: "external"; href: string };

/** Demo builds served by this app from frontend/public/demos/ */
const LOCAL_DEMO_PREFIX = "/demos/";

function isItchHost(host: string): boolean {
  return host === "itch.io" || host.endsWith(".itch.io");
}

export function classifyDemo(url: string | null | undefined): DemoSource {
  const value = url?.trim();
  if (!value) return { kind: "none" };

  if (value.startsWith(LOCAL_DEMO_PREFIX) && !value.includes("..")) {
    return { kind: "embed", src: value, sameOrigin: true };
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { kind: "none" };
  }
  // Anything but http(s) (javascript:, data:, file:) is never rendered.
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { kind: "none" };
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();
  const href = parsed.toString();

  // itch.io's HTML5 player: the embed-upload page, or the build itself on
  // itch's CDN (html-classic.itch.zone/html/<id>/index.html).
  if (host === "itch.io" && path.startsWith("/embed-upload/")) {
    return { kind: "embed", src: href, sameOrigin: false };
  }
  if (host.endsWith(".itch.zone")) {
    return { kind: "embed", src: href, sameOrigin: false };
  }

  // Store pages (itch.io/embed/<id> is the store card widget, not a game)
  if (host === "store.steampowered.com" || host === "steamcommunity.com") {
    return { kind: "store", store: "Steam", href };
  }
  if (isItchHost(host)) {
    return { kind: "store", store: "itch.io", href };
  }

  // A hosted HTML5 build that points straight at its page
  if (path.endsWith(".html") || path.endsWith(".htm")) {
    return { kind: "embed", src: href, sameOrigin: false };
  }

  return { kind: "external", href };
}

/** Sandbox for the demo iframe. Same-origin builds don't get allow-same-origin,
 * which would let their scripts reach Ludera's own storage. */
export function demoSandbox(source: Extract<DemoSource, { kind: "embed" }>): string {
  const base = "allow-scripts allow-pointer-lock allow-forms";
  return source.sameOrigin ? base : `${base} allow-same-origin`;
}

/** Button text for a demo, so the game page and homepage say the same thing. */
export function demoActionLabel(source: DemoSource): string | null {
  switch (source.kind) {
    case "embed":
      return "Play Demo";
    case "store":
      return `Play on ${source.store}`;
    case "external":
      return "Open demo site";
    case "none":
      return null;
  }
}
