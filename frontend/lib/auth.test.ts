// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { clearSession, getSessionUser, getToken, login } from "./auth";

const tokenResponse = {
  access_token: "header.payload.signature",
  token_type: "bearer",
  expires_in: 3600,
  user: {
    user_id: "u-1",
    username: "alice",
    email: "alice@test.dev",
    role: "player",
    roles: ["player"],
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

describe("auth session", () => {
  it("login stores the token and user", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => tokenResponse }),
    );

    await login({ email: "alice@test.dev", password: "correct-horse" });

    expect(getToken()).toBe("header.payload.signature");
    expect(getSessionUser()?.username).toBe("alice");
  });

  it("login shows the backend's error message and stores nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: "Invalid email or password." }),
      }),
    );

    await expect(login({ email: "a@b.co", password: "nope" })).rejects.toThrow(
      "Invalid email or password.",
    );
    expect(getToken()).toBeNull();
  });

  it("an expired token counts as signed out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => tokenResponse }),
    );
    await login({ email: "alice@test.dev", password: "correct-horse" });

    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 2 * 3600 * 1000);

    expect(getToken()).toBeNull();
    expect(getSessionUser()).toBeNull();
  });

  it("clearSession logs out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => tokenResponse }),
    );
    await login({ email: "alice@test.dev", password: "correct-horse" });

    clearSession();

    expect(getToken()).toBeNull();
  });
});
