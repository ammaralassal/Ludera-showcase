/**
 * auth.ts
 *
 * Sign-up / login calls and the signed-in session.
 *
 * The session (JWT + basic user info) is kept in localStorage so it survives
 * page reloads. Components that need to react to log in / log out should use
 * the `useSession()` hook.
 */

import { useEffect, useState } from "react";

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
    clearSession();
    return null;
  }
  return token;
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

/** React hook: the signed-in user (re-renders on log in / log out). */
export function useSession(): { user: SessionUser | null; ready: boolean } {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const update = () => {
      setUser(getSessionUser());
      setReady(true);
    };
    update();
    window.addEventListener(AUTH_CHANGE_EVENT, update);
    window.addEventListener("storage", update); // log in/out in another tab
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  return { user, ready };
}
