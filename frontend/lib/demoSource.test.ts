import { describe, expect, it } from "vitest";

import { classifyDemo, demoActionLabel, demoSandbox } from "./demoSource";

describe("classifyDemo", () => {
  it("has nothing to show for an empty demo_url", () => {
    expect(classifyDemo(null)).toEqual({ kind: "none" });
    expect(classifyDemo("   ")).toEqual({ kind: "none" });
  });

  it("embeds builds checked in under /demos/", () => {
    expect(classifyDemo("/demos/neon-drift/index.html")).toEqual({
      kind: "embed",
      src: "/demos/neon-drift/index.html",
      sameOrigin: true,
    });
    expect(classifyDemo("/demos/../admin").kind).toBe("none");
  });

  it("embeds itch.io HTML5 players and hosted .html builds", () => {
    expect(classifyDemo("https://itch.io/embed-upload/123456?color=333").kind).toBe("embed");
    expect(classifyDemo("https://html-classic.itch.zone/html/123/index.html").kind).toBe("embed");
    expect(classifyDemo("https://games.example.com/mygame/index.html")).toMatchObject({
      kind: "embed",
      sameOrigin: false,
    });
  });

  it("labels store pages instead of embedding them", () => {
    expect(classifyDemo("https://store.steampowered.com/app/440/")).toMatchObject({
      kind: "store",
      store: "Steam",
    });
    expect(classifyDemo("https://studio.itch.io/cool-game")).toMatchObject({
      kind: "store",
      store: "itch.io",
    });
    // The itch store widget is a card, not a playable build
    expect(classifyDemo("https://itch.io/embed/123456")).toMatchObject({ kind: "store" });
  });

  it("treats any other site as an external link", () => {
    expect(classifyDemo("https://ludera.dev/demo/starfall")).toEqual({
      kind: "external",
      href: "https://ludera.dev/demo/starfall",
    });
  });

  it("never renders script or local-file URLs", () => {
    expect(classifyDemo("javascript:alert(1)")).toEqual({ kind: "none" });
    expect(classifyDemo("data:text/html,<script>alert(1)</script>")).toEqual({ kind: "none" });
    expect(classifyDemo("file:///etc/passwd")).toEqual({ kind: "none" });
  });
});

describe("demoSandbox", () => {
  it("keeps checked-in builds out of Ludera's origin", () => {
    expect(demoSandbox({ kind: "embed", src: "/demos/x/index.html", sameOrigin: true })).not.toContain(
      "allow-same-origin"
    );
    expect(
      demoSandbox({ kind: "embed", src: "https://itch.io/embed-upload/1", sameOrigin: false })
    ).toContain("allow-same-origin");
  });
});

describe("demoActionLabel", () => {
  it("names the store instead of promising an in-app demo", () => {
    expect(demoActionLabel(classifyDemo("/demos/x/index.html"))).toBe("Play Demo");
    expect(demoActionLabel(classifyDemo("https://store.steampowered.com/app/1"))).toBe("Play on Steam");
    expect(demoActionLabel(classifyDemo("https://a.itch.io/b"))).toBe("Play on itch.io");
    expect(demoActionLabel(classifyDemo("https://example.com/demo"))).toBe("Open demo site");
    expect(demoActionLabel(classifyDemo(null))).toBeNull();
  });
});
