import { expect, test } from "@playwright/test";

import { PASSWORD, keyScreenshot, logInViaUi, uniqueId } from "./helpers";

test("a new user signs up, logs out and logs back in", async ({ page }, testInfo) => {
  // A fresh account every run: nothing depends on seeded users.
  const id = uniqueId();
  const user = { username: `e2e_signup_${id}`, email: `signup_${id}@example.com`, password: PASSWORD };

  await page.goto("/signup");
  await page.getByLabel("Username").fill(user.username);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByLabel("Confirm password").fill(user.password);
  await page.getByRole("button", { name: "Sign up" }).click();

  // Sign-up signs the player in and returns to the homepage.
  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("header-username")).toHaveText(user.username);

  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page.getByTestId("header-username")).toBeHidden();
  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();

  await logInViaUi(page, user);
  await expect(page).toHaveURL("/");
  await keyScreenshot(page, testInfo, "01-signed-in");
});
