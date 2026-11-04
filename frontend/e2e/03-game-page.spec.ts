import { expect, test } from "@playwright/test";

import { createApprovedGame, keyScreenshot, registerUser, uploadApprovedClip } from "./helpers";

test("a visitor opens a game page from a feed clip", async ({ page, request }, testInfo) => {
  const developer = await registerUser(request, { developer: true, prefix: "e2e_dev" });
  const game = await createApprovedGame(request, developer);
  const clip = await uploadApprovedClip(request, developer, game);

  await page.goto("/feed");
  // The title under the clip links to the game page (ClipGameLink).
  await page.getByRole("link", { name: clip.title, exact: true }).click();

  await expect(page).toHaveURL(`/game/${game.gameId}`);
  await expect(page.getByRole("heading", { level: 1, name: game.title })).toBeVisible();
  await expect(page.getByText(game.description).first()).toBeVisible();
  await expect(page.getByText(`@${developer.username}`).first()).toBeVisible();

  // Show the game header (title, description) in the screenshot.
  await page.evaluate(() => window.scrollTo(0, 0));
  await keyScreenshot(page, testInfo, "03-game-page");
});
