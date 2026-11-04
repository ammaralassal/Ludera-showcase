import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  // Next.js leaves JSX untouched ("preserve"), so tell the test runner
  // to turn JSX into React calls itself.
  oxc: {
    jsx: { runtime: "automatic" },
  },
  test: {
    // e2e/ holds the Playwright specs (pnpm run test:e2e), not Vitest tests.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
  resolve: {
    // Same "@/..." shortcut as tsconfig.json, so tests can import app code.
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
});
