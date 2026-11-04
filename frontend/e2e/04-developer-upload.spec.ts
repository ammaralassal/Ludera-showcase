import { expect, test } from "@playwright/test";

import {
  API_URL,
  TEST_CLIP_PATH,
  createApprovedGame,
  keyScreenshot,
  logInViaUi,
  registerUser,
  uniqueId,
} from "./helpers";

test("a developer uploads a clip and sees it in their clip list", async ({ page, request }, testInfo) => {
  // Sign-up with "I'm a game developer" gives the developer role; the game
  // must be approved before the upload form is enabled.
  const developer = await registerUser(request, { developer: true, prefix: "e2e_dev" });
  await createApprovedGame(request, developer);
  const clipTitle = `E2E upload ${uniqueId()}`;

  await logInViaUi(page, developer);
  await page.goto("/developer/clips");
  await expect(page.getByRole("heading", { name: "Gameplay Clips", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "New clip" }).click();
  await page.locator('input[type="file"]').setInputFiles(TEST_CLIP_PATH);
  await page.getByLabel("Clip title").fill(clipTitle);

  const upload = page.waitForResponse(
    (res) => res.url().startsWith(`${API_URL}/videos/upload`) && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Upload clip" }).click();
  const response = await upload;
  expect(response.status()).toBe(201);
  const clip = (await response.json()) as { playback_url: string };

  // The new clip is listed, waiting for admin approval.
  const listed = page.getByRole("listitem").filter({ hasText: clipTitle });
  await expect(listed).toBeVisible();
  await expect(listed).toContainText(/pending/i);

  // The file really is in MinIO: its presigned playback URL serves the MP4.
  const stored = await request.get(clip.playback_url);
  expect(stored.status()).toBe(200);
  expect(stored.headers()["content-type"]).toBe("video/mp4");

  await listed.scrollIntoViewIfNeeded();
  await keyScreenshot(page, testInfo, "04-uploaded-clip");
});
