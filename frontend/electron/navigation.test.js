import { describe, expect, it } from "vitest";
import { canOpenExternally, isInAppUrl } from "./navigation.js";

const APP = "http://127.0.0.1:51234/feed";

describe("isInAppUrl", () => {
  it("keeps routes on the bundled server in the window", () => {
    expect(isInAppUrl("http://127.0.0.1:51234/game/abc", APP)).toBe(true);
    expect(isInAppUrl("http://127.0.0.1:51234/", APP)).toBe(true);
  });

  it("treats other hosts and ports as external", () => {
    expect(isInAppUrl("https://store.steampowered.com/app/1", APP)).toBe(false);
    expect(isInAppUrl("http://127.0.0.1:8000/games", APP)).toBe(false);
    expect(isInAppUrl("http://localhost:51234/feed", APP)).toBe(false);
  });

  it("treats everything as external from the error page or a bad URL", () => {
    expect(isInAppUrl("http://127.0.0.1:51234/", "data:text/html,oops")).toBe(false);
    expect(isInAppUrl("not a url", APP)).toBe(false);
  });
});

describe("canOpenExternally", () => {
  it("allows web and mail links", () => {
    expect(canOpenExternally("https://itch.io/game")).toBe(true);
    expect(canOpenExternally("http://example.com")).toBe(true);
    expect(canOpenExternally("mailto:team@example.com")).toBe(true);
  });

  it("refuses local files and scripts", () => {
    expect(canOpenExternally("file:///etc/passwd")).toBe(false);
    expect(canOpenExternally("javascript:alert(1)")).toBe(false);
    expect(canOpenExternally("garbage")).toBe(false);
  });
});
