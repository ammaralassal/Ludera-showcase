import { expect, test } from "@playwright/test";

import {
  createApprovedGame,
  keyScreenshot,
  logInViaUi,
  registerUser,
  uploadApprovedClip,
} from "./helpers";

test("a signed-in player plays a clip from the discovery feed", async ({ page, request }, testInfo) => {
  // Own data: a developer with an approved game and a clip stored in MinIO.
  const developer = await registerUser(request, { developer: true, prefix: "e2e_dev" });
  const game = await createApprovedGame(request, developer);
  const clip = await uploadApprovedClip(request, developer, game);
  const player = await registerUser(request, { prefix: "e2e_player" });

  await logInViaUi(page, player);
  await page.getByRole("link", { name: "Feed", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Feed", level: 1 })).toBeVisible();

  const video = page.getByLabel(`Gameplay clip: ${clip.title}`, { exact: true });
  await video.scrollIntoViewIfNeeded();
  await expect(video).toBeVisible();
  // Wait until the browser has data to play (MinIO presigned URL resolved).
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(2);

  // A real click on the video starts playback (native controls).
  await video.click();

  // Actually playing: not paused and the playhead moves forward.
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && !v.ended)).toBe(true);
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0.5);
  await expect(video).toHaveJSProperty("error", null);

  await keyScreenshot(page, testInfo, "02-clip-playing");
});
