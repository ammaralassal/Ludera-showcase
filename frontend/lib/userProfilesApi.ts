import { authHeaders, handleUnauthorized } from "./auth";
import type { ProfileThemeId } from "./profileThemes";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export const BIO_MAX_LENGTH = 500;
export const DISPLAY_NAME_MAX_LENGTH = 50;

export interface PublicProfile {
  user_id: string;
  username: string;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  theme: ProfileThemeId;
  is_customized: boolean;
  updated_at: string | null;
}

export interface ProfileUpdate {
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  theme: ProfileThemeId;
}

export type ProfileField = keyof ProfileUpdate;
export type ProfileFieldErrors = Partial<Record<ProfileField, string>>;

/** Thrown on a failed save; carries per-field messages when the API gave them. */
export class ProfileSaveError extends Error {
  constructor(
    message: string,
    public fieldErrors: ProfileFieldErrors = {}
  ) {
    super(message);
  }
}

export class NotAuthenticatedError extends Error {}

export async function getPublicProfile(
  username: string
): Promise<PublicProfile | null> {
  const res = await fetch(
    `${API_BASE}/user-profiles/${encodeURIComponent(username)}`,
    { cache: "no-store" }
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to load profile (${res.status})`);
  return res.json() as Promise<PublicProfile>;
}

export async function getMyProfile(): Promise<PublicProfile> {
  const res = await fetch(`${API_BASE}/me/profile`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  if (res.status === 401) {
    handleUnauthorized();
    throw new NotAuthenticatedError();
  }
  if (!res.ok) throw new Error(`Failed to load your profile (${res.status})`);
  return res.json() as Promise<PublicProfile>;
}

export async function updateMyProfile(
  data: ProfileUpdate
): Promise<PublicProfile> {
  const res = await fetch(`${API_BASE}/me/profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(data),
  });

  if (res.ok) return res.json() as Promise<PublicProfile>;
  if (res.status === 401) {
    handleUnauthorized();
    throw new NotAuthenticatedError();
  }

  const body = await res.json().catch(() => null);

  // FastAPI validation errors: { detail: [{ loc: ["body", "bio"], msg }] }
  if (res.status === 422 && Array.isArray(body?.detail)) {
    const fieldErrors: ProfileFieldErrors = {};
    for (const issue of body.detail) {
      const field = issue?.loc?.[issue.loc.length - 1] as ProfileField;
      if (field && !fieldErrors[field]) {
        fieldErrors[field] = String(issue.msg).replace(/^Value error, /, "");
      }
    }
    throw new ProfileSaveError("Please fix the highlighted fields.", fieldErrors);
  }

  throw new ProfileSaveError(
    typeof body?.detail === "string"
      ? body.detail
      : `Failed to save profile (${res.status})`
  );
}

/** Client-side mirror of the backend rules, so errors show before a round trip. */
export function validateProfile(data: ProfileUpdate): ProfileFieldErrors {
  const errors: ProfileFieldErrors = {};

  const name = data.display_name.trim();
  if (!name) errors.display_name = "Display name is required";
  else if (name.length > DISPLAY_NAME_MAX_LENGTH)
    errors.display_name = `Display name must be at most ${DISPLAY_NAME_MAX_LENGTH} characters`;

  if ((data.bio ?? "").length > BIO_MAX_LENGTH)
    errors.bio = `Bio must be at most ${BIO_MAX_LENGTH} characters`;

  for (const field of ["avatar_url", "banner_url"] as const) {
    const value = data[field]?.trim();
    if (value && !isHttpUrl(value)) errors[field] = "Must be a valid http(s) URL";
  }

  return errors;
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !!url.host;
  } catch {
    return false;
  }
}
