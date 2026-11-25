"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { ApiError, updateAccount, type AccountUpdate } from "@/lib/auth";
import { type AccountForm, type FieldErrors, hasErrors, validateAccount } from "@/lib/authValidation";
import { useSession } from "@/lib/useSession";

const emptyForm: AccountForm = {
  username: "",
  email: "",
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

export default function AccountSettingsPage() {
  const { user, ready } = useSession();
  const [form, setForm] = useState<AccountForm>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<AccountForm>>({});
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fill the form once the session has loaded.
  const userId = user?.user_id;
  useEffect(() => {
    if (user) setForm((f) => ({ ...f, username: user.username, email: user.email }));
    // Only when the signed-in account changes, not on every save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  function set<K extends keyof AccountForm>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError("");
    setSaved("");

    const errors = validateAccount(form, user.email);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;

    const update: AccountUpdate = {};
    const username = form.username.trim();
    const email = form.email.trim().toLowerCase();
    if (username !== user.username) update.username = username;
    if (email !== user.email.toLowerCase()) update.email = email;
    if (form.newPassword) update.new_password = form.newPassword;
    if (update.email || update.new_password) update.current_password = form.currentPassword;
    if (Object.keys(update).length === 0) {
      setSaved("Nothing to change.");
      return;
    }

    setIsSubmitting(true);
    try {
      await updateAccount(update);
      setForm((f) => ({ ...f, currentPassword: "", newPassword: "", confirmPassword: "" }));
      setSaved("Account updated.");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError(`${err.message} Pick a different one.`);
      } else {
        setError(err instanceof Error ? err.message : "Couldn't update your account.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!ready) return null;

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="text-center">
          <p className="mb-4">Log in to change your account settings.</p>
          <Link href="/login?next=/settings/account" className="btn btn-primary">
            Log in
          </Link>
        </div>
      </div>
    );
  }

  const fieldError = (name: keyof AccountForm) =>
    fieldErrors[name] && <p className="text-xs text-red-400 mt-1">{fieldErrors[name]}</p>;

  return (
    <div className="min-h-screen flex justify-center p-8">
      <div className="w-full max-w-md">
        <h1 className="mb-2">Account settings</h1>
        <p className="text-[var(--text-muted)] mb-8">
          Change your login details.{" "}
          <Link href="/settings/profile" className="text-[var(--accent-primary)]">
            Edit your public profile
          </Link>
        </p>

        {error && (
          <div role="alert" className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm mb-6">
            {error}
          </div>
        )}
        {saved && (
          <div role="status" className="p-4 rounded-lg bg-green-500/10 text-green-400 text-sm mb-6">
            {saved}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          <div>
            <label htmlFor="username">Username</label>
            <input
              id="username"
              value={form.username}
              onChange={(e) => set("username", e.target.value)}
              autoComplete="username"
              aria-invalid={!!fieldErrors.username}
            />
            {fieldError("username")}
          </div>

          <div>
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              autoComplete="email"
              aria-invalid={!!fieldErrors.email}
            />
            {fieldError("email")}
          </div>

          <fieldset className="space-y-6">
            <legend className="text-sm text-[var(--text-muted)] mb-4">
              Change password (leave blank to keep your current one). Changing your email
              also needs your current password.
            </legend>
            <div>
              <label htmlFor="current-password">Current password</label>
              <input
                id="current-password"
                type="password"
                value={form.currentPassword}
                onChange={(e) => set("currentPassword", e.target.value)}
                autoComplete="current-password"
                aria-invalid={!!fieldErrors.currentPassword}
              />
              {fieldError("currentPassword")}
            </div>
            <div>
              <label htmlFor="new-password">New password</label>
              <input
                id="new-password"
                type="password"
                value={form.newPassword}
                onChange={(e) => set("newPassword", e.target.value)}
                autoComplete="new-password"
                aria-invalid={!!fieldErrors.newPassword}
              />
              {fieldError("newPassword")}
            </div>
            <div>
              <label htmlFor="confirm-password">Confirm new password</label>
              <input
                id="confirm-password"
                type="password"
                value={form.confirmPassword}
                onChange={(e) => set("confirmPassword", e.target.value)}
                autoComplete="new-password"
                aria-invalid={!!fieldErrors.confirmPassword}
              />
              {fieldError("confirmPassword")}
            </div>
          </fieldset>

          <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
            {isSubmitting ? "Saving…" : "Save changes"}
          </button>
        </form>
      </div>
    </div>
  );
}
