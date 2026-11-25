import { describe, expect, it } from "vitest";

import { safeNextPath } from "./safeRedirect";

const ORIGIN = "http://localhost:3000";

describe("safeNextPath", () => {
  it("keeps in-app paths with their query and hash", () => {
    expect(safeNextPath("/library", ORIGIN)).toBe("/library");
    expect(safeNextPath("/game/1?tab=clips#top", ORIGIN)).toBe("/game/1?tab=clips#top");
  });

  it("falls back to / when there is no next", () => {
    expect(safeNextPath(null, ORIGIN)).toBe("/");
    expect(safeNextPath("", ORIGIN)).toBe("/");
  });

  it.each([
    "/\\evil.com",
    "\\\\evil.com",
    "/path\\..\\x",
    "//evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "evil.com",
  ])("rejects %s", (next) => {
    expect(safeNextPath(next, ORIGIN)).toBe("/");
  });
});
