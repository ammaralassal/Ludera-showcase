"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { login } from "@/lib/auth";
import { type FieldErrors, type LoginForm, hasErrors, validateLogin } from "@/lib/authValidation";
import { safeNextPath } from "@/lib/safeRedirect";

/** Only follow ?next= when it points inside this app. */
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return safeNextPath(next, window.location.origin);
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<LoginForm>>({});
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expired, setExpired] = useState(false);

  // Read in an effect (not useSearchParams) so the page needs no Suspense boundary.
  useEffect(() => {
    setExpired(new URLSearchParams(window.location.search).get("expired") === "1");
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const errors = validateLogin({ email, password });
    setFieldErrors(errors);
    if (hasErrors(errors)) return;

    setIsSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      router.push(nextPath());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-8">
      <div className="w-full max-w-md">
        <h1 className="mb-2">Log in</h1>
        <p className="text-[var(--text-muted)] mb-8">Welcome back to Ludera.</p>

        {expired && !error && (
          <div role="status" className="p-4 rounded-lg bg-yellow-500/10 text-yellow-300 text-sm mb-6">
            Your session expired. Please log in again.
          </div>
        )}

        {error && (
          <div role="alert" className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm mb-6">
            {error}
          </div>
        )}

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
              aria-invalid={!!fieldErrors.email}
            />
            {fieldErrors.email && <p className="text-xs text-red-400 mt-1">{fieldErrors.email}</p>}
          </div>

          <div>
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              aria-invalid={!!fieldErrors.password}
            />
            {fieldErrors.password && (
              <p className="text-xs text-red-400 mt-1">{fieldErrors.password}</p>
            )}
            <p className="text-right text-sm mt-2">
              <Link href="/forgot-password" className="text-[var(--accent-primary)]">
                Forgot password?
              </Link>
            </p>
          </div>

          <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
            {isSubmitting ? "Logging in…" : "Log in"}
          </button>
        </form>

        <p className="text-center text-[var(--text-muted)] text-sm mt-8">
          New to Ludera?{" "}
          <Link href="/signup" className="text-[var(--accent-primary)]">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
