"use client";

import { useEffect, useState } from "react";

import { AUTH_CHANGE_EVENT, getSessionUser, type SessionUser } from "./auth";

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
