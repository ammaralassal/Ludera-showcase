/**
 * safeRedirect.ts
 *
 * Checks a `?next=` value before the login page sends the user there, so a
 * crafted link can't bounce someone to another site after they log in.
 */

/**
 * `next` when it is a path inside this app, otherwise "/".
 *
 * Rejects absolute URLs, protocol-relative `//evil.com`, and backslashes
 * (browsers read `/\evil.com` as `//evil.com`).
 */
export function safeNextPath(next: string | null | undefined, origin: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return "/";
  }
  try {
    const url = new URL(next, origin);
    if (url.origin !== new URL(origin).origin) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}
