// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { saveSession } from "./auth";
import { attachClipWatch, createWatchSession, reportClipWatch } from "./clipWatch";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("createWatchSession", () => {
  it("waits for pause instead of sending on every time update", () => {
    const reports: number[] = [];
    const session = createWatchSession("clip", (_id, seconds) => reports.push(seconds));

    session.onTimeUpdate(0);
    session.onTimeUpdate(1);
    session.onTimeUpdate(2.5);

    expect(reports).toEqual([]);
    session.onPause();
    expect(reports).toEqual([2.5]);
  });

  it("sends once when playback crosses five seconds", () => {
    const reports: number[] = [];
    const session = createWatchSession("clip", (_id, seconds) => reports.push(seconds));

    let time = 0;
    session.onTimeUpdate(time);
    for (let step = 0; step < 20; step += 1) {
      time += 0.25;
      session.onTimeUpdate(time);
    }

    expect(reports).toEqual([5]);
  });

  it("does not count a seek", () => {
    const reports: number[] = [];
    const session = createWatchSession("clip", (_id, seconds) => reports.push(seconds));

    session.onTimeUpdate(0);
    session.onTimeUpdate(1);
    session.onTimeUpdate(40);
    session.onPause();

    expect(reports).toEqual([1]);
  });

  it("flushes the played prefix when the clip loops", () => {
    const reports: number[] = [];
    const session = createWatchSession("clip", (_id, seconds) => reports.push(seconds));

    session.onTimeUpdate(0);
    session.onTimeUpdate(3);
    session.onTimeUpdate(0.2);

    expect(reports).toEqual([3]);
  });

  it("keeps going when the reporter throws", () => {
    const session = createWatchSession("clip", () => {
      throw new Error("offline");
    });

    session.onTimeUpdate(0);
    session.onTimeUpdate(1);

    expect(() => session.onPause()).not.toThrow();
  });
});

describe("reportClipWatch", () => {
  it("posts with keepalive and ignores a rejected beacon", () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error("offline")));
    vi.stubGlobal("fetch", fetchMock);
    saveSession({
      access_token: "test-token",
      token_type: "bearer",
      expires_in: 3600,
      user: { user_id: "user-1", username: "user-1", email: "user-1@ludera.dev", role: "player", roles: ["player"] },
    });

    expect(() => reportClipWatch("clip-1", 5)).not.toThrow();

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/videos/clip-1/watch",
      expect.objectContaining({
        method: "POST",
        keepalive: true,
        body: JSON.stringify({ watched_seconds: 5 }),
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          Authorization: "Bearer test-token",
        }),
      }),
    );
  });

  it("stays anonymous when nobody is signed in", () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response()));
    vi.stubGlobal("fetch", fetchMock);
    reportClipWatch("clip-1", 2);

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("does not call fetch for zero seconds", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    reportClipWatch("clip-1", 0);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("swallows a fetch implementation that throws", () => {
    vi.stubGlobal("fetch", () => {
      throw new Error("no fetch");
    });

    expect(() => reportClipWatch("clip-1", 1)).not.toThrow();
  });
});

describe("attachClipWatch", () => {
  it("sends one beacon when the video pauses", () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response()));
    vi.stubGlobal("fetch", fetchMock);
    const video = document.createElement("video");
    Object.defineProperty(video, "currentTime", { writable: true, value: 0 });

    const stop = attachClipWatch(video, "clip-9");
    video.currentTime = 1.25;
    video.dispatchEvent(new Event("timeupdate"));
    video.dispatchEvent(new Event("pause"));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ watched_seconds: 1.25 });
    stop();
  });

  it("reports a view when playback starts", () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response())));
    const reportView = vi.fn();
    const video = document.createElement("video");

    const stop = attachClipWatch(video, "clip-9", reportView);
    video.dispatchEvent(new Event("playing"));
    stop();
    video.dispatchEvent(new Event("playing"));

    expect(reportView).toHaveBeenCalledTimes(1);
    expect(reportView).toHaveBeenCalledWith("clip-9");
  });
});
