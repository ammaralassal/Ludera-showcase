#!/usr/bin/env node
/**
 * Builds the E2E pull-request report (CAP-59). Run from frontend/ in CI after
 * `pnpm run test:e2e`, whether the tests passed or not.
 *
 * - Reads Playwright's JSON report (test-results/results.json).
 * - Copies each test's key screenshot (or its failure screenshot) into
 *   e2e-publish/, ready to be pushed to the screenshots branch.
 * - Writes e2e-publish/comment.md: a pass/fail table plus the screenshots,
 *   linked from SCREENSHOT_BASE_URL.
 *
 * Env: SCREENSHOT_BASE_URL (required, no trailing slash), RUN_URL (optional).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const MARKER = "<!-- ludera-e2e-report -->";

const RESULTS = "test-results/results.json";
const OUT_DIR = "e2e-publish";
const baseUrl = process.env.SCREENSHOT_BASE_URL ?? "";
const runUrl = process.env.RUN_URL ?? "";

/** Every test in the report, with its final result. */
function collectTests(suite, file = suite.file) {
  const tests = [];
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      const result = test.results?.at(-1) ?? {};
      tests.push({
        title: spec.title,
        file: spec.file ?? file,
        status: result.status ?? "skipped",
        duration: result.duration ?? 0,
        attachments: result.attachments ?? [],
        error: result.error?.message ?? "",
      });
    }
  }
  for (const child of suite.suites ?? []) tests.push(...collectTests(child, child.file ?? file));
  return tests;
}

const ICON = { passed: "✅", failed: "❌", timedOut: "⏱️", interrupted: "⛔", skipped: "⏭️" };

function firstLine(text) {
  // Strip ANSI colours and keep the error short enough for a table cell.
  const clean = text.replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0].trim();
  const short = clean.length > 140 ? `${clean.slice(0, 137)}...` : clean;
  return short.replace(/\|/g, "\\|").replace(/</g, "&lt;");
}

function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const lines = [MARKER, "## End-to-end tests (Playwright)", ""];

  if (!existsSync(RESULTS)) {
    lines.push(
      "❌ **The Playwright suite did not produce results.** A setup step (services, API, " +
        "Next.js build or start) probably failed before the tests ran. Check the job log" +
        (runUrl ? ` in [this run](${runUrl}).` : "."),
    );
    writeFileSync(path.join(OUT_DIR, "comment.md"), lines.join("\n") + "\n");
    return;
  }

  const report = JSON.parse(readFileSync(RESULTS, "utf8"));
  const tests = (report.suites ?? []).flatMap((s) => collectTests(s));
  const passed = tests.filter((t) => t.status === "passed").length;
  const failed = tests.length - passed;

  lines.push(
    failed === 0
      ? `✅ **All ${tests.length} tests passed.**`
      : `❌ **${failed} of ${tests.length} tests did not pass.** Traces are in the run's \`e2e-report\` artifact.`,
    "",
    "| | Test | File | Time |",
    "|---|---|---|---|",
  );

  const images = [];
  for (const test of tests) {
    const note = test.status === "passed" || !test.error ? "" : `<br><sub>${firstLine(test.error)}</sub>`;
    lines.push(
      `| ${ICON[test.status] ?? "❔"} | ${test.title}${note} | \`${test.file}\` | ${(test.duration / 1000).toFixed(1)}s |`,
    );

    // Key screenshots are attachments named like "02-clip-playing".
    const key = test.attachments.find((a) => /^\d\d-/.test(a.name) && a.path && existsSync(a.path));
    const failure = test.attachments.find((a) => a.name === "screenshot" && a.path && existsSync(a.path));
    const shot = key ?? failure;
    if (shot) {
      const prefix = path.basename(test.file).match(/^\d+/)?.[0] ?? String(images.length + 1);
      const name = key ? `${key.name}.png` : `${prefix}-failed.png`;
      copyFileSync(shot.path, path.join(OUT_DIR, name));
      images.push({ test, name, isFailure: !key });
    }
  }

  if (images.length > 0 && baseUrl) {
    lines.push("", "### Screenshots", "");
    for (const { test, name, isFailure } of images) {
      const caption = `${ICON[test.status] ?? "❔"} ${test.title}${isFailure ? " (at failure)" : ""}`;
      lines.push(
        "<details open>",
        `<summary>${caption}</summary>`,
        "",
        `<img src="${baseUrl}/${name}?raw=true" alt="${name}" width="720">`,
        "",
        "</details>",
        "",
      );
    }
  }

  if (runUrl) lines.push("", `<sub>[Workflow run](${runUrl})</sub>`);
  writeFileSync(path.join(OUT_DIR, "comment.md"), lines.join("\n") + "\n");
}

main();
