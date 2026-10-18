"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ProfileAvatar from "../../components/profile-avatar";
import {
  BIO_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  NotAuthenticatedError,
  ProfileSaveError,
  getMyProfile,
  updateMyProfile,
  validateProfile,
} from "../../../lib/userProfilesApi";
import type {
  ProfileField,
  ProfileFieldErrors,
  ProfileUpdate,
  PublicProfile,
} from "../../../lib/userProfilesApi";
import {
  PROFILE_THEME_IDS,
  PROFILE_THEMES,
  getProfileTheme,
  profileThemeStyle,
} from "../../../lib/profileThemes";
import type { ProfileThemeId } from "../../../lib/profileThemes";

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────

type FormState = {
  display_name: string;
  bio: string;
  avatar_url: string;
  banner_url: string;
  theme: ProfileThemeId;
};

function toForm(p: PublicProfile): FormState {
  return {
    display_name: p.display_name,
    bio: p.bio ?? "",
    avatar_url: p.avatar_url ?? "",
    banner_url: p.banner_url ?? "",
    theme: getProfileTheme(p.theme).id,
  };
}

function toPayload(f: FormState): ProfileUpdate {
  const orNull = (s: string) => s.trim() || null;
  return {
    display_name: f.display_name.trim(),
    bio: orNull(f.bio),
    avatar_url: orNull(f.avatar_url),
    banner_url: orNull(f.banner_url),
    theme: f.theme,
  };
}

const FIELD_ORDER: ProfileField[] = [
  "display_name",
  "avatar_url",
  "banner_url",
  "bio",
  "theme",
];

const errorTextStyle = {
  margin: "6px 0 0",
  fontSize: "0.8125rem",
  color: "#FF6B6B",
} as const;

const hintTextStyle = {
  margin: "6px 0 0",
  fontSize: "0.8125rem",
  color: "var(--text-muted)",
} as const;

function inputStyle(invalid: boolean) {
  return invalid ? { borderColor: "#FF6B6B" } : undefined;
}

// ─────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" style={errorTextStyle}>
      {message}
    </p>
  );
}

function ProfilePreview({ form, username }: { form: FormState; username: string }) {
  const theme = getProfileTheme(form.theme);
  const name = form.display_name.trim() || username;
  const banner = form.banner_url.trim();
  const [bannerFailed, setBannerFailed] = useState(false);

  useEffect(() => setBannerFailed(false), [banner]);

  return (
    <div
      aria-label="Profile preview"
      style={{
        ...profileThemeStyle(theme),
        backgroundColor: "var(--bg-primary)",
        border: "1px solid var(--bg-elevated)",
        borderRadius: "12px",
        overflow: "hidden",
      }}
    >
      <div style={{ height: "96px", background: theme.bannerFallback }}>
        {banner && !bannerFailed && (
          <img
            src={banner}
            alt=""
            onError={() => setBannerFailed(true)}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        )}
      </div>
      <div style={{ padding: "0 16px 18px" }}>
        <div style={{ marginTop: "-32px" }}>
          <ProfileAvatar
            src={form.avatar_url.trim() || null}
            name={name}
            size={64}
            radius={theme.avatarRadius}
            ring={theme.avatarRing}
          />
        </div>
        <div
          style={{
            marginTop: "10px",
            fontWeight: 700,
            color: "var(--text-primary)",
            overflowWrap: "anywhere",
          }}
        >
          {name}
        </div>
        <div style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
          @{username}
        </div>
        <p
          style={{
            margin: "12px 0 0",
            fontSize: "0.8125rem",
            lineHeight: 1.6,
            color: form.bio.trim() ? "var(--text-primary)" : "var(--text-muted)",
            fontStyle: form.bio.trim() ? "normal" : "italic",
            whiteSpace: "pre-line",
            overflowWrap: "anywhere",
            display: "-webkit-box",
            WebkitLineClamp: 5,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {form.bio.trim() || "No bio yet."}
        </p>
        <span
          className="btn btn-primary btn-sm"
          aria-hidden="true"
          style={{ marginTop: "14px", pointerEvents: "none" }}
        >
          Follow
        </span>
      </div>
    </div>
  );
}

function CenteredMessage({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      style={{
        minHeight: "60vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "16px",
        padding: "48px 24px",
        textAlign: "center",
      }}
    >
      <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700 }}>{title}</h2>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────

type LoadState =
  | { status: "loading" }
  | { status: "signed_out" }
  | { status: "error"; message: string }
  | { status: "ready"; userId: string; profile: PublicProfile };

export default function EditProfilePage() {
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [form, setForm] = useState<FormState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const userId = localStorage.getItem("currentUserId");
    if (!userId) {
      setLoad({ status: "signed_out" });
      return;
    }
    getMyProfile(userId)
      .then((profile) => {
        setLoad({ status: "ready", userId, profile });
        setForm(toForm(profile));
      })
      .catch((err) => {
        if (err instanceof NotAuthenticatedError) setLoad({ status: "signed_out" });
        else setLoad({ status: "error", message: "Couldn't load your profile. Please try again." });
      });
  }, []);

  if (load.status === "loading" || (load.status === "ready" && !form)) {
    return (
      <main style={{ maxWidth: "1040px", margin: "0 auto", padding: "40px 24px" }}>
        <div
          style={{
            width: "220px",
            height: "32px",
            borderRadius: "6px",
            backgroundColor: "var(--bg-elevated)",
          }}
        />
        <div
          style={{
            marginTop: "32px",
            height: "420px",
            borderRadius: "12px",
            backgroundColor: "var(--bg-secondary)",
          }}
        />
      </main>
    );
  }

  if (load.status === "signed_out") {
    return (
      <CenteredMessage title="Sign in to edit your profile">
        <p style={{ margin: 0, color: "var(--text-muted)" }}>
          Your profile can only be edited while you&apos;re signed in.
        </p>
        <Link href="/" className="btn btn-primary">
          Go home
        </Link>
      </CenteredMessage>
    );
  }

  if (load.status === "error") {
    return (
      <CenteredMessage title={load.message}>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>
          Retry
        </button>
      </CenteredMessage>
    );
  }

  // load.status === "ready" && form !== null from here on
  const { userId, profile } = load;
  const current = form!;
  const bioLength = current.bio.length;
  const bioOver = bioLength > BIO_MAX_LENGTH;

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    setSavedAt(null);
    // Clear the error for a field as soon as the user edits it.
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  }

  function focusFirstError(errors: ProfileFieldErrors) {
    const first = FIELD_ORDER.find((f) => errors[f]);
    if (!first) return;
    const el = formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`);
    el?.focus();
    el?.scrollIntoView({ block: "center" });
  }

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (saving) return;

    const payload = toPayload(current);
    const errors = validateProfile(payload);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Please fix the highlighted fields. Nothing was saved.");
      focusFirstError(errors);
      return;
    }

    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const saved = await updateMyProfile(userId, payload);
      setLoad({ status: "ready", userId, profile: saved });
      setForm(toForm(saved));
      setSavedAt(Date.now());
    } catch (err) {
      if (err instanceof NotAuthenticatedError) {
        setLoad({ status: "signed_out" });
      } else if (err instanceof ProfileSaveError) {
        setFieldErrors(err.fieldErrors);
        setFormError(`${err.message} Nothing was saved.`);
        focusFirstError(err.fieldErrors);
      } else {
        setFormError("Couldn't reach the server. Nothing was saved — please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  }

  return (
    <main style={{ maxWidth: "1040px", margin: "0 auto", padding: "40px 24px 80px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: "16px",
          flexWrap: "wrap",
        }}
      >
        <h1 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 700 }}>Edit profile</h1>
        <Link href={`/user/${profile.username}`} style={{ fontSize: "0.875rem" }}>
          View public profile →
        </Link>
      </div>

      <div
        className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]"
        style={{ marginTop: "28px", alignItems: "start" }}
      >
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          onKeyDown={handleKeyDown}
          noValidate
          className="card"
          style={{ display: "flex", flexDirection: "column", gap: "24px" }}
        >
          {formError && (
            <div
              role="alert"
              style={{
                padding: "12px 16px",
                borderRadius: "8px",
                border: "1px solid #FF6B6B55",
                backgroundColor: "#FF6B6B14",
                color: "#FF9B9B",
                fontSize: "0.875rem",
              }}
            >
              {formError}
            </div>
          )}

          {/* Display name */}
          <div>
            <label htmlFor="display_name">Display name</label>
            <input
              id="display_name"
              name="display_name"
              type="text"
              value={current.display_name}
              onChange={(e) => update("display_name", e.target.value)}
              autoComplete="off"
              spellCheck={false}
              data-1p-ignore
              aria-invalid={!!fieldErrors.display_name}
              aria-describedby="display_name-error"
              style={inputStyle(!!fieldErrors.display_name)}
            />
            <FieldError id="display_name-error" message={fieldErrors.display_name} />
            {!fieldErrors.display_name && (
              <p style={hintTextStyle}>
                Required · up to {DISPLAY_NAME_MAX_LENGTH} characters
              </p>
            )}
          </div>

          {/* Avatar */}
          <div>
            <label htmlFor="avatar_url">Avatar image URL</label>
            <input
              id="avatar_url"
              name="avatar_url"
              type="url"
              inputMode="url"
              placeholder="https://…/avatar.png"
              value={current.avatar_url}
              onChange={(e) => update("avatar_url", e.target.value)}
              autoComplete="off"
              spellCheck={false}
              data-1p-ignore
              aria-invalid={!!fieldErrors.avatar_url}
              aria-describedby="avatar_url-error"
              style={inputStyle(!!fieldErrors.avatar_url)}
            />
            <FieldError id="avatar_url-error" message={fieldErrors.avatar_url} />
            {!fieldErrors.avatar_url && (
              <p style={hintTextStyle}>Square images work best. Leave empty to use your initial.</p>
            )}
          </div>

          {/* Banner */}
          <div>
            <label htmlFor="banner_url">Banner image URL</label>
            <input
              id="banner_url"
              name="banner_url"
              type="url"
              inputMode="url"
              placeholder="https://…/banner.jpg"
              value={current.banner_url}
              onChange={(e) => update("banner_url", e.target.value)}
              autoComplete="off"
              spellCheck={false}
              data-1p-ignore
              aria-invalid={!!fieldErrors.banner_url}
              aria-describedby="banner_url-error"
              style={inputStyle(!!fieldErrors.banner_url)}
            />
            <FieldError id="banner_url-error" message={fieldErrors.banner_url} />
            {!fieldErrors.banner_url && (
              <p style={hintTextStyle}>Wide images (about 5:1) look best. Leave empty for the theme gradient.</p>
            )}
          </div>

          {/* Bio */}
          <div>
            <label htmlFor="bio">Bio</label>
            <textarea
              id="bio"
              name="bio"
              rows={5}
              value={current.bio}
              onChange={(e) => update("bio", e.target.value)}
              placeholder="Tell other players what you're into…"
              aria-invalid={!!fieldErrors.bio || bioOver}
              aria-describedby="bio-count bio-error"
              style={{ resize: "vertical", ...inputStyle(!!fieldErrors.bio || bioOver) }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}>
              <div>
                <FieldError id="bio-error" message={fieldErrors.bio} />
              </div>
              <p
                id="bio-count"
                aria-live="polite"
                style={{
                  ...hintTextStyle,
                  flexShrink: 0,
                  fontVariantNumeric: "tabular-nums",
                  color: bioOver ? "#FF6B6B" : "var(--text-muted)",
                }}
              >
                {bioLength}/{BIO_MAX_LENGTH}
              </p>
            </div>
          </div>

          {/* Theme */}
          <fieldset style={{ border: "none", margin: 0, padding: 0, minWidth: 0 }}>
            <legend
              style={{
                marginBottom: "8px",
                color: "var(--text-muted)",
                fontSize: "0.875rem",
                padding: 0,
              }}
            >
              Profile theme
            </legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {PROFILE_THEME_IDS.map((id) => {
                const t = PROFILE_THEMES[id];
                const selected = current.theme === id;
                return (
                  <label
                    key={id}
                    className="theme-option"
                    style={{
                      ...profileThemeStyle(t),
                      margin: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                      padding: "12px",
                      minHeight: "44px",
                      borderRadius: "10px",
                      cursor: "pointer",
                      backgroundColor: "var(--bg-primary)",
                      border: `2px solid ${selected ? "var(--accent-primary)" : "var(--bg-elevated)"}`,
                      transition: "border-color 150ms ease",
                    }}
                  >
                    <input
                      type="radio"
                      name="theme"
                      value={id}
                      checked={selected}
                      onChange={() => update("theme", id)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      style={{
                        height: "36px",
                        borderRadius: "6px",
                        background: t.bannerFallback,
                        position: "relative",
                      }}
                    >
                      <span
                        style={{
                          position: "absolute",
                          right: "8px",
                          bottom: "8px",
                          width: "12px",
                          height: "12px",
                          borderRadius: "50%",
                          backgroundColor: "var(--accent-primary)",
                        }}
                      />
                    </span>
                    <span style={{ color: "var(--text-primary)", fontWeight: 600, fontSize: "0.875rem" }}>
                      {t.label}
                    </span>
                    <span style={{ color: "var(--text-muted)", fontSize: "0.75rem", lineHeight: 1.4 }}>
                      {t.description}
                    </span>
                  </label>
                );
              })}
            </div>
            <FieldError id="theme-error" message={fieldErrors.theme} />
          </fieldset>

          <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
              title="Save (Ctrl/⌘ + Enter)"
              style={{ minHeight: "44px", minWidth: "140px", opacity: saving ? 0.7 : 1 }}
            >
              {saving ? "Saving…" : "Save changes"}
            </button>
            <span role="status" style={{ fontSize: "0.875rem", color: "#4CAF50" }}>
              {savedAt && (
                <>
                  Saved.{" "}
                  <Link href={`/user/${profile.username}`}>View profile</Link>
                </>
              )}
            </span>
          </div>
        </form>

        <aside className="lg:sticky" style={{ top: "81px" }}>
          <p
            style={{
              margin: "0 0 10px",
              fontSize: "0.75rem",
              fontWeight: 700,
              color: "var(--text-muted)",
              textTransform: "uppercase",
              letterSpacing: "0.1em",
            }}
          >
            Preview
          </p>
          <ProfilePreview form={current} username={profile.username} />
        </aside>
      </div>
    </main>
  );
}
