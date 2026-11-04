"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import {
  fetchStudioAnalytics,
  NotDeveloperError,
  NotSignedInError,
} from "@/lib/clipAnalytics";
import { useSession } from "@/lib/useSession";

import AnalyticsDashboard, { type DashboardState } from "./AnalyticsDashboard";

function Restricted({ message, href, label }: { message: string; href: string; label: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] px-4 py-8">
      <div className="max-w-[360px] text-center">
        <h1 className="!mb-2 !text-2xl">Access restricted</h1>
        <p
          className="mb-6 text-sm"
          style={{ color: "color-mix(in srgb, var(--text-muted) 55%, var(--text-primary))" }}
        >
          {message}
        </p>
        <Link href={href} className="btn btn-primary">
          {label}
        </Link>
      </div>
    </main>
  );
}

export default function DeveloperAnalyticsPage() {
  const { user, ready } = useSession();
  const isDeveloper = !!user?.roles.includes("developer");
  const [state, setState] = useState<DashboardState>({ status: "loading" });
  const [denied, setDenied] = useState<"signed-out" | "not-developer" | null>(null);

  const load = useCallback(async () => {
    setState({ status: "loading" });
    try {
      setState({ status: "ready", data: await fetchStudioAnalytics() });
    } catch (err) {
      if (err instanceof NotSignedInError) return setDenied("signed-out");
      if (err instanceof NotDeveloperError) return setDenied("not-developer");
      setState({
        status: "error",
        message: err instanceof Error ? err.message : "Something went wrong.",
      });
    }
  }, []);

  useEffect(() => {
    if (ready && isDeveloper) void load();
  }, [ready, isDeveloper, load]);

  if (!ready) return <AnalyticsDashboard state={{ status: "loading" }} />;

  if (!user || denied === "signed-out") {
    return (
      <Restricted
        message="Log in with your developer account to see your clip analytics."
        href="/login?next=/developer/analytics"
        label="Log in"
      />
    );
  }

  if (!isDeveloper || denied === "not-developer") {
    return (
      <Restricted
        message="Analytics are for studios. You need a developer account to see this page."
        href="/dev/create"
        label="Become a Developer"
      />
    );
  }

  return <AnalyticsDashboard state={state} onRetry={() => void load()} />;
}
