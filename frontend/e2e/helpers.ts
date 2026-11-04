import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";

/** The FastAPI backend the Next.js build was pointed at (NEXT_PUBLIC_API_URL). */
export const API_URL = process.env.E2E_API_URL ?? "http://127.0.0.1:8100";

/** The demo admin that backend/seed.py creates on API startup. */
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@ludera.dev";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "ludera123";

export const PASSWORD = "e2e-password-123";

/** A tiny (~22 KB, 6 s) VP9-in-MP4 clip that Playwright's Chromium can play. */
export const TEST_CLIP_PATH = path.join(__dirname, "fixtures", "test-clip.mp4");

/** Folder for the named screenshots CI posts on the pull request. */
const SCREENSHOT_DIR = path.join(__dirname, "..", "e2e-screenshots");

export interface TestUser {
  username: string;
  email: string;
  password: string;
  token: string;
}

export interface TestGame {
  gameId: string;
  title: string;
  description: string;
}

/** Short id that is unique per run and per test, so no two tests share data. */
export function uniqueId(): string {
  return `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
}

async function ok<T>(res: Awaited<ReturnType<APIRequestContext["post"]>>, what: string): Promise<T> {
  if (!res.ok()) {
    throw new Error(`${what} failed: HTTP ${res.status()} ${await res.text()}`);
  }
  return (await res.json()) as T;
}

/** Register a brand-new account through the API (not the UI). */
export async function registerUser(
  request: APIRequestContext,
  { developer = false, prefix = "e2e" }: { developer?: boolean; prefix?: string } = {},
): Promise<TestUser> {
  const id = uniqueId();
  const user = {
    username: `${prefix}_${id}`,
    email: `${prefix}_${id}@example.com`,
    password: PASSWORD,
  };
  const res = await request.post(`${API_URL}/auth/register`, {
    data: { ...user, is_developer: developer },
  });
  const body = await ok<{ access_token: string }>(res, "Register");
  return { ...user, token: body.access_token };
}

async function adminToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${API_URL}/auth/login`, {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  return (await ok<{ access_token: string }>(res, "Admin login")).access_token;
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Create a game for `developer` and have the seeded admin approve it. */
export async function createApprovedGame(
  request: APIRequestContext,
  developer: TestUser,
): Promise<TestGame> {
  const id = uniqueId();
  const game = {
    title: `E2E Game ${id}`,
    description: `An end-to-end test game (${id}) with a short playable clip.`,
  };
  const created = await ok<{ game_id: string }>(
    await request.post(`${API_URL}/games/`, {
      headers: bearer(developer.token),
      data: { ...game, platform: "Web", genre: "Puzzle", status: "released" },
    }),
    "Create game",
  );
  await ok(
    await request.post(`${API_URL}/admin/games/${created.game_id}/approve`, {
      headers: bearer(await adminToken(request)),
    }),
    "Approve game",
  );
  return { gameId: created.game_id, ...game };
}

/**
 * Upload the test clip to MinIO through the real upload endpoint, then have
 * the admin approve it so it shows up in the public feed.
 */
export async function uploadApprovedClip(
  request: APIRequestContext,
  developer: TestUser,
  game: TestGame,
): Promise<{ clipId: string; title: string }> {
  const title = `${game.title} trailer`;
  const clip = await ok<{ clip_id: string }>(
    await request.post(`${API_URL}/videos/upload`, {
      headers: bearer(developer.token),
      multipart: {
        game_id: game.gameId,
        title,
        file: {
          name: "test-clip.mp4",
          mimeType: "video/mp4",
          buffer: readFileSync(TEST_CLIP_PATH),
        },
      },
    }),
    "Upload clip",
  );
  await ok(
    await request.post(`${API_URL}/admin/clips/${clip.clip_id}/approve`, {
      headers: bearer(await adminToken(request)),
    }),
    "Approve clip",
  );
  return { clipId: clip.clip_id, title };
}

/** Log in through the real login form and wait for the signed-in header. */
export async function logInViaUi(page: Page, user: { email: string; password: string; username: string }) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByTestId("header-username")).toHaveText(user.username);
}

/**
 * Save a named full-page screenshot of the test's key moment. CI posts these
 * on the pull request; they are also attached to the Playwright report.
 */
export async function keyScreenshot(page: Page, testInfo: TestInfo, name: string) {
  const file = path.join(SCREENSHOT_DIR, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  await testInfo.attach(name, { path: file, contentType: "image/png" });
}
