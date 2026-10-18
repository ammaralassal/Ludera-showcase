"use client";

import { useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/**
 * Dev/demo helper: pick which existing account you are "signed in" as.
 * There is no password check — it only sets the localStorage keys the app
 * already reads (currentUserId, plus developer_id/developer_username for
 * developers), then reloads. Real sign-in is a separate task.
 */
export default function AccountSwitcher() {
  const [users, setUsers] = useState<{ user_id: string; username: string }[]>([]);
  const [currentId, setCurrentId] = useState("");

  useEffect(() => {
    setCurrentId(localStorage.getItem("currentUserId") ?? "");
    fetch(`${API_BASE}/users/`)
      .then((res) => (res.ok ? res.json() : []))
      .then(setUsers)
      .catch(() => setUsers([]));
  }, []);

  async function switchTo(userId: string) {
    for (const key of ["currentUserId", "developer_id", "developer_username", "game_id"]) {
      localStorage.removeItem(key);
    }
    const user = users.find((u) => u.user_id === userId);
    if (user) {
      localStorage.setItem("currentUserId", user.user_id);
      // Developers have a developer profile; that's what the portal checks for.
      const profile = await fetch(`${API_BASE}/profiles/${encodeURIComponent(user.username)}`);
      if (profile.ok) {
        localStorage.setItem("developer_id", user.user_id);
        localStorage.setItem("developer_username", user.username);
      }
    }
    window.location.reload();
  }

  return (
    <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", color: "var(--text-muted)" }}>
      Account
      <select
        value={currentId}
        onChange={(e) => void switchTo(e.target.value)}
        style={{ width: "auto", padding: "4px 8px", fontSize: "0.8rem" }}
      >
        <option value="">Signed out</option>
        {users.map((u) => (
          <option key={u.user_id} value={u.user_id}>
            @{u.username}
          </option>
        ))}
      </select>
    </label>
  );
}
