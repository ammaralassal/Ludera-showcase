"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { resetPassword } from "@/lib/auth";
import { hasErrors, validateNewPassword } from "@/lib/authValidation";

export default function ResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ReturnType<typeof validateNewPassword>>({});
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Read in an effect (not useSearchParams) so the page needs no Suspense boundary.
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") ?? "");
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const errors = validateNewPassword(newPassword, confirmPassword);
    setFieldErrors(errors);
    if (hasErrors(errors) || !token) return;

    setIsSubmitting(true);
    try {
      const res = await resetPassword(token, newPassword);
      setDone(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reset your password.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-8">
      <div className="w-full max-w-md">
        <h1 className="mb-2">Choose a new password</h1>

        {token === "" && (
          <div role="alert" className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm my-6">
            This reset link is missing its token.{" "}
            <Link href="/forgot-password" className="text-[var(--accent-primary)]">
              Request a new link
            </Link>
            .
          </div>
        )}

        {error && (
          <div role="alert" className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm my-6">
            {error}{" "}
            <Link href="/forgot-password" className="text-[var(--accent-primary)]">
              Request a new link
            </Link>
            .
          </div>
        )}

        {done ? (
          <div role="status" className="p-4 rounded-lg bg-[var(--bg-secondary)] text-sm my-6">
            {done}{" "}
            <Link href="/login" className="text-[var(--accent-primary)]">
              Log in
            </Link>
          </div>
        ) : (
          token && (
            <form onSubmit={handleSubmit} noValidate className="space-y-6 mt-8">
              <div>
                <label htmlFor="new-password">New password</label>
                <input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  aria-invalid={!!fieldErrors.newPassword}
                />
                {fieldErrors.newPassword && (
                  <p className="text-xs text-red-400 mt-1">{fieldErrors.newPassword}</p>
                )}
              </div>

              <div>
                <label htmlFor="confirm-password">Confirm new password</label>
                <input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  aria-invalid={!!fieldErrors.confirmPassword}
                />
                {fieldErrors.confirmPassword && (
                  <p className="text-xs text-red-400 mt-1">{fieldErrors.confirmPassword}</p>
                )}
              </div>

              <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
                {isSubmitting ? "Saving…" : "Set new password"}
              </button>
            </form>
          )
        )}
      </div>
    </div>
  );
}
