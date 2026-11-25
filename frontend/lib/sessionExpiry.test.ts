// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  expiredLoginUrl,
  getToken,
  handleUnauthorized,
  navigation,
  requestPasswordReset,
  saveSession,
  updateAccount,
} from "./auth";
import { listNotifications } from "./notificationsApi";

const session = {
  access_token: "header.payload.signature",
  token_type: "bearer",
  expires_in: 3600,
  user: {
    user_id: "u-1",
    username: "alice",
    email: "alice@test.dev",
    role: "player" as const,
    roles: ["player" as const],
  },
};

const realGo = navigation.go;
let go = vi.fn();

beforeEach(() => {
  go = vi.fn();
  navigation.go = go;
  window.history.replaceState(null, "", "/library?tab=saved");
});

afterEach(() => {
  navigation.go = realGo;
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

function fakeResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe("expired sessions", () => {
  it("builds the login URL with next and expired=1", () => {
    expect(expiredLoginUrl("/library?tab=saved")).toBe(
      "/login?next=%2Flibrary%3Ftab%3Dsaved&expired=1",
    );
  });

  it("a 401 for a signed-in user logs out and goes to login", async () => {
    saveSession(session);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(fakeResponse(401, { detail: "Token has expired." })),
    );

    await expect(listNotifications("u-1")).rejects.toThrow();

    expect(localStorage.getItem("ludera_token")).toBeNull();
    expect(go).toHaveBeenCalledWith(expiredLoginUrl("/library?tab=saved"));
  });

  it("a 401 for a signed-out visitor does not redirect", () => {
    handleUnauthorized();
    expect(go).not.toHaveBeenCalled();
  });

  it("a token that runs out locally also goes to login", () => {
    saveSession(session);
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 2 * 3600 * 1000);

    expect(getToken()).toBeNull();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("does not redirect from the login page itself", () => {
    window.history.replaceState(null, "", "/login");
    saveSession(session);

    handleUnauthorized();

    expect(go).not.toHaveBeenCalled();
    expect(localStorage.getItem("ludera_token")).toBeNull();
  });
});

describe("account and password reset calls", () => {
  it("updateAccount sends the token and refreshes the stored user", async () => {
    saveSession(session);
    const fetchMock = vi
      .fn()
      .mockResolvedValue(fakeResponse(200, { ...session.user, username: "alice2" }));
    vi.stubGlobal("fetch", fetchMock);

    const user = await updateAccount({ username: "alice2" });

    expect(user.username).toBe("alice2");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/account$/);
    expect(init.method).toBe("PATCH");
    expect(init.headers.Authorization).toBe("Bearer header.payload.signature");
    expect(JSON.parse(localStorage.getItem("ludera_user") ?? "{}").username).toBe("alice2");
  });

  it("updateAccount surfaces a 409 with its status", async () => {
    saveSession(session);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(fakeResponse(409, { detail: "Username is already taken." })),
    );

    const err = await updateAccount({ username: "bob" }).catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(409);
    expect(err.message).toBe("Username is already taken.");
  });

  it("requestPasswordReset returns the dev-mode link", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        fakeResponse(200, { message: "ok", reset_url: "http://x/reset-password?token=t" }),
      ),
    );

    const res = await requestPasswordReset("alice@test.dev");

    expect(res.reset_url).toContain("token=t");
  });
});
