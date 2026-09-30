import { defineConfig } from "vitest/config";

export default defineConfig({
  // Next.js leaves JSX untouched ("preserve"), so tell the test runner
  // to turn JSX into React calls itself.
  oxc: {
    jsx: { runtime: "automatic" },
  },
});