import { describe, expect, it } from "vitest";

import { validateLogin, validateSignup } from "./authValidation";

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
