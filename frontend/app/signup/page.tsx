"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { register } from "@/lib/auth";
import { type FieldErrors, type SignupForm, hasErrors, validateSignup } from "@/lib/authValidation";

interface FormState extends SignupForm {
  isDeveloper: boolean;
}

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    isDeveloper: false,
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<SignupForm>>({});
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const errors = validateSignup(form);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;

    setIsSubmitting(true);
    try {
      await register({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        is_developer: form.isDeveloper,
      });
      // Developers continue to set up their studio profile.
      router.push(form.isDeveloper ? "/dev/create" : "/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-up failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const fieldError = (name: keyof SignupForm) =>
    fieldErrors[name] && <p className="text-xs text-red-400 mt-1">{fieldErrors[name]}</p>;

  return (
    <div className="min-h-screen flex items-center justify-center p-8">
      <div className="w-full max-w-md">
        <h1 className="mb-2">Create your account</h1>
        <p className="text-[var(--text-muted)] mb-8">Discover and support indie games.</p>

        {error && (
          <div role="alert" className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm mb-6">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          <div>
            <label htmlFor="username">Username</label>
            <input
              id="username"
              name="username"
              type="text"
              value={form.username}
              onChange={handleChange}
              placeholder="your_username"
              autoComplete="username"
              spellCheck={false}
              aria-invalid={!!fieldErrors.username}
            />
            {fieldError("username")}
          </div>

          <div>
            <label htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="you@example.com"
              autoComplete="email"
              aria-invalid={!!fieldErrors.email}
            />
            {fieldError("email")}
          </div>

          <div>
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              aria-invalid={!!fieldErrors.password}
            />
            {fieldError("password")}
          </div>

          <div>
            <label htmlFor="confirmPassword">Confirm password</label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              value={form.confirmPassword}
              onChange={handleChange}
              autoComplete="new-password"
              aria-invalid={!!fieldErrors.confirmPassword}
            />
            {fieldError("confirmPassword")}
          </div>

          <label
            className="text-sm"
            style={{ display: "flex", alignItems: "center", gap: "12px", cursor: "pointer" }}
          >
            <input
              name="isDeveloper"
              type="checkbox"
              checked={form.isDeveloper}
              onChange={handleChange}
              style={{ width: "auto" }}
            />
            I&apos;m a game developer and want to publish games
          </label>

          <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
            {isSubmitting ? "Creating account…" : "Sign up"}
          </button>
        </form>

        <p className="text-center text-[var(--text-muted)] text-sm mt-8">
          Already have an account?{" "}
          <Link href="/login" className="text-[var(--accent-primary)]">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
