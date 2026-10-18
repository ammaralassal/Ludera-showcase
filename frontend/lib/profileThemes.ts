import type { CSSProperties } from "react";

// Keep ids in sync with backend/schemas/user_profile.py (ProfileTheme).
export const PROFILE_THEME_IDS = ["default", "dark_accent", "studio"] as const;
export type ProfileThemeId = (typeof PROFILE_THEME_IDS)[number];

export interface ProfileTheme {
  id: ProfileThemeId;
  label: string;
  description: string;
  /**
   * Design-token overrides scoped to the profile subtree. Anything inside
   * that reads var(--bg-*) / var(--accent-*) re-skins automatically, so the
   * theme is applied in the server-rendered HTML with no JS.
   */
  vars: Record<string, string>;
  /** Banner shown when the user hasn't set a banner image. */
  bannerFallback: string;
  /** Avatar frame. */
  avatarRadius: string;
  avatarRing: string;
}

export const PROFILE_THEMES: Record<ProfileThemeId, ProfileTheme> = {
  default: {
    id: "default",
    label: "Default",
    description: "The standard Ludera look.",
    vars: {},
    bannerFallback:
      "linear-gradient(135deg, #1a1520 0%, #211D1D 45%, #1c2233 100%)",
    avatarRadius: "50%",
    avatarRing: "var(--bg-elevated)",
  },
  dark_accent: {
    id: "dark_accent",
    label: "Dark accent",
    description: "Near-black surfaces with a warm amber accent.",
    vars: {
      "--bg-primary": "#121012",
      "--bg-secondary": "#1b181b",
      "--bg-elevated": "#2a2429",
      "--accent-primary": "#FFB400",
      "--accent-primary-hover": "#FFD400",
      "--accent-on": "#1b1400",
    },
    bannerFallback:
      "linear-gradient(135deg, #120f0a 0%, #2a1d05 50%, #121012 100%)",
    avatarRadius: "50%",
    avatarRing: "var(--accent-primary)",
  },
  studio: {
    id: "studio",
    label: "Studio",
    description: "Cool slate tones with a squared, framed avatar.",
    vars: {
      "--bg-primary": "#161b22",
      "--bg-secondary": "#1d242e",
      "--bg-elevated": "#2a3441",
      "--accent-primary": "#3DD6C4",
      "--accent-primary-hover": "#6BE4D6",
      "--accent-on": "#06201d",
    },
    bannerFallback:
      "linear-gradient(135deg, #10161d 0%, #1a2a33 50%, #161b22 100%)",
    avatarRadius: "18px",
    avatarRing: "var(--accent-primary)",
  },
};

export function isProfileThemeId(value: unknown): value is ProfileThemeId {
  return (
    typeof value === "string" &&
    (PROFILE_THEME_IDS as readonly string[]).includes(value)
  );
}

export function getProfileTheme(id: string | null | undefined): ProfileTheme {
  return isProfileThemeId(id) ? PROFILE_THEMES[id] : PROFILE_THEMES.default;
}

/** Inline style that scopes a theme's token overrides to one element. */
export function profileThemeStyle(theme: ProfileTheme): CSSProperties {
  return theme.vars as CSSProperties;
}
