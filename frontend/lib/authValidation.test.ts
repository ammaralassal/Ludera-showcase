import { describe, expect, it } from "vitest";

import {
  validateAccount,
  validateEmail,
  validateLogin,
  validateNewPassword,
  validateSignup,
} from "./authValidation";

const goodAccount = {
  username: "alice_01",
  email: "alice@test.dev",
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

describe("validateAccount", () => {
  it("accepts a name/email change without touching the password", () => {
    expect(validateAccount(goodAccount)).toEqual({});
  });

  it("needs the current password when a new one is typed", () => {
    const errors = validateAccount({
      ...goodAccount,
      newPassword: "brand-new-pass",
      confirmPassword: "brand-new-pass",
    });
    expect(errors).toEqual({ currentPassword: "Enter your current password." });
  });

  it("needs the current password when the email changes", () => {
    const changed = { ...goodAccount, email: "new@test.dev" };
    expect(validateAccount(changed, "alice@test.dev")).toEqual({
      currentPassword: "Enter your current password.",
    });
    expect(validateAccount({ ...changed, currentPassword: "secret-pass" }, "alice@test.dev")).toEqual({});
    expect(validateAccount(goodAccount, "Alice@Test.dev")).toEqual({});
  });

  it("checks username and email", () => {
    const errors = validateAccount({ ...goodAccount, username: "a!", email: "nope" });
    expect(errors.username).toBeDefined();
    expect(errors.email).toBeDefined();
  });
});

describe("validateNewPassword / validateEmail", () => {
  it("rejects short and mismatched passwords", () => {
    expect(validateNewPassword("short", "other")).toEqual({
      newPassword: "Password must be at least 8 characters.",
      confirmPassword: "Passwords do not match.",
    });
    expect(validateNewPassword("long-enough", "long-enough")).toEqual({});
  });

  it("checks an email on its own", () => {
    expect(validateEmail("")).toBe("Enter your email.");
    expect(validateEmail("a@b.co")).toBeUndefined();
  });
});

const goodSignup = {
  username: "alice_01",
  email: "alice@test.dev",
  password: "correct-horse",
  confirmPassword: "correct-horse",
};

describe("validateSignup", () => {
  it("accepts a valid form", () => {
    expect(validateSignup(goodSignup)).toEqual({});
  });

  it("rejects a bad username, email, short password and mismatched confirm", () => {
    const errors = validateSignup({
      username: "a b",
      email: "not-an-email",
      password: "short",
      confirmPassword: "different",
    });

    expect(Object.keys(errors).sort()).toEqual(["confirmPassword", "email", "password", "username"]);
  });
});

describe("validateLogin", () => {
  it("requires email and password", () => {
    expect(validateLogin({ email: "", password: "" })).toEqual({
      email: "Enter your email.",
      password: "Enter your password.",
    });
  });
});
