// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import SiteHeader from "./SiteHeader";
import { getToken, saveSession } from "@/lib/auth";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function signIn() {
  saveSession({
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
  });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  push.mockClear();
});

describe("SiteHeader", () => {
  it("shows Log in and Sign up when signed out", () => {
    render(<SiteHeader />);

    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign up" })).toBeTruthy();
  });

  it("shows the username and a Logout button when signed in", () => {
    signIn();
    render(<SiteHeader />);

    expect(screen.getByTestId("header-username").textContent).toBe("alice");
    expect(screen.getByRole("button", { name: "Logout" })).toBeTruthy();
  });

  it("Logout deletes the token and goes to the homepage", () => {
    signIn();
    render(<SiteHeader />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Logout" }));
    });

    expect(getToken()).toBeNull();
    expect(push).toHaveBeenCalledWith("/");
    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
  });
});
