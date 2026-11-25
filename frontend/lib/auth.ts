/**
 * auth.ts
 *
 * Sign-up / login calls and the signed-in session.
 *
 * The session (JWT + basic user info) is kept in localStorage so it survives
 * page reloads. Components that need to react to log in / log out should use
 * the `useSession()` hook in `lib/useSession.ts`. This file has no React imports
 * because server pages load it through the API clients.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const TOKEN_KEY = "ludera_token";
const USER_KEY = "ludera_user";
const EXPIRES_KEY = "ludera_token_expires_at";

/** Fired on window whenever the session changes in this tab. */
export const AUTH_CHANGE_EVENT = "ludera-auth-change";

export type Role = "player" | "developer" | "admin";

export interface SessionUser {
  user_id: string;
  username: string;
  email: string;
  role: Role;
  roles: Role[];
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: SessionUser;
}

export interface RegisterData {
  username: string;
  email: string;
  password: string;
  is_developer?: boolean;
}

export interface LoginData {
  email: string;
  password: string;
}

// ─── API calls ───────────────────────────────────────────────────────────────

async function postAuth(path: string, body: unknown): Promise<TokenResponse> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(errorMessage(data?.detail, res.status));
  }

  const data = (await res.json()) as TokenResponse;
  saveSession(data);
  return data;
}

/** Create an account and sign in straight away. */
export function register(data: RegisterData): Promise<TokenResponse> {
  return postAuth("/auth/register", data);
}

/** Log in with email + password and store the session. */
export function login(data: LoginData): Promise<TokenResponse> {
  return postAuth("/auth/login", data);
}

/** Error from an API call; `status` lets the UI tell a 409 from other failures. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function sendJson<T>(path: string, body: unknown, method = "POST"): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  });
  if (res.status === 401) handleUnauthorized();
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(errorMessage(data?.detail, res.status), res.status);
  }
  return (await res.json()) as T;
}

export interface ForgotPasswordResponse {
  message: string;
  /** Only set when the backend runs with PASSWORD_RESET_DEV_MODE=true. */
  reset_url: string | null;
}

/** Ask for a reset link. The reply is the same whether or not the email exists. */
export function requestPasswordReset(email: string): Promise<ForgotPasswordResponse> {
  return sendJson("/auth/forgot-password", { email });
}

/** Set a new password with the token from a reset link. */
export function resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
  return sendJson("/auth/reset-password", { token, new_password: newPassword });
}

export interface AccountUpdate {
  username?: string;
  email?: string;
  current_password?: string;
  new_password?: string;
}

/** Change the signed-in user's username, email or password, and refresh the stored user. */
export async function updateAccount(update: AccountUpdate): Promise<SessionUser> {
  const user = await sendJson<SessionUser>("/account", update, "PATCH");
  if (hasStorage() && localStorage.getItem(TOKEN_KEY)) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    notify();
  }
  return user;
}

/** FastAPI returns either a string or a list of validation errors in `detail`. */
function errorMessage(detail: unknown, status: number): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return `Request failed (${status})`;
}

// ─── Session storage ────────────────────────────────────────────────────────

function hasStorage(): boolean {
  return typeof window !== "undefined" && !!window.localStorage;
}

function notify(): void {
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function saveSession(data: TokenResponse): void {
  if (!hasStorage()) return;
  const expiresAt = Date.now() + data.expires_in * 1000;
  localStorage.setItem(TOKEN_KEY, data.access_token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  localStorage.setItem(EXPIRES_KEY, String(expiresAt));
  notify();
}

/** Remove the token and user info (log out). */
export function clearSession(): void {
  if (!hasStorage()) return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(EXPIRES_KEY);
  notify();
}

function isExpired(): boolean {
  const expiresAt = Number(localStorage.getItem(EXPIRES_KEY));
  return !!expiresAt && Date.now() >= expiresAt;
}

/** The current token, or null when signed out or expired. */
export function getToken(): string | null {
  if (!hasStorage()) return null;
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  if (isExpired()) {
    sessionExpired();
    return null;
  }
  return token;
}

// ─── Expired sessions ───────────────────────────────────────────────────────

// Pages where an expired-session redirect would loop or get in the way.
const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password"];

/** Swappable so tests can see where we would have gone. */
export const navigation = {
  go: (url: string) => window.location.assign(url),
};

/** `/login?next=<path>&expired=1` for the given in-app path. */
export function expiredLoginUrl(path: string): string {
  const params = new URLSearchParams({ next: path, expired: "1" });
  return `/login?${params.toString()}`;
}

/**
 * Log out and send the user to the login page with a "session expired"
 * message, then back to where they were. Called when a stored token runs out
 * or the API rejects it.
 */
export function sessionExpired(): void {
  if (!hasStorage()) return;
  clearSession();
  const { pathname, search } = window.location;
  if (AUTH_PAGES.includes(pathname)) return;
  navigation.go(expiredLoginUrl(pathname + search));
}

/**
 * API clients call this on a 401. If a token was sent, the server no longer
 * accepts it, so the session is over. Signed-out callers are left alone (the
 * page shows its own "log in to ..." prompt).
 */
export function handleUnauthorized(): void {
  if (!hasStorage() || !localStorage.getItem(TOKEN_KEY)) return;
  sessionExpired();
}

/** The signed-in user, or null. */
export function getSessionUser(): SessionUser | null {
  if (!getToken()) return null;
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) ?? "null") as SessionUser | null;
  } catch {
    return null;
  }
}

/**
 * `{ Authorization: "Bearer <token>" }` when signed in, otherwise `{}`.
 * Spread into fetch headers for any call that acts as the signed-in user.
 */
export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
