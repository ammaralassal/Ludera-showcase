"use client";

import { useState } from "react";
import Link from "next/link";

import { requestPasswordReset } from "@/lib/auth";
import { validateEmail } from "@/lib/authValidation";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const invalid = validateEmail(email);
    setEmailError(invalid ?? "");
    if (invalid) return;

    setIsSubmitting(true);
    try {
      const res = await requestPasswordReset(email.trim());
      setMessage(res.message);
      setResetUrl(res.reset_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-8">
      <div className="w-full max-w-md">
        <h1 className="mb-2">Forgot password</h1>
        <p className="text-[var(--text-muted)] mb-8">
          Enter your account email and we&apos;ll send you a reset link.
        </p>

        {error && (
          <div role="alert" className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm mb-6">
            {error}
          </div>
        )}

        {message ? (
          <div role="status" className="p-4 rounded-lg bg-[var(--bg-secondary)] text-sm mb-6 space-y-3">
            <p>{message}</p>
            {resetUrl && (
              // Dev mode only: no email is sent, so the link is shown here.
              <p className="break-all">
                <span className="text-[var(--text-muted)]">Dev mode reset link: </span>
                <a href={resetUrl} className="text-[var(--accent-primary)]">
                  {resetUrl}
                </a>
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            <div>
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                aria-invalid={!!emailError}
              />
              {emailError && <p className="text-xs text-red-400 mt-1">{emailError}</p>}
            </div>

            <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
              {isSubmitting ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}

        <p className="text-center text-[var(--text-muted)] text-sm mt-8">
          <Link href="/login" className="text-[var(--accent-primary)]">
            Back to log in
          </Link>
        </p>
      </div>
    </div>
  );
}
