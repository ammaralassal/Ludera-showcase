import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Next.js leaves JSX untouched ("preserve"), so tell the test runner
  // to turn JSX into React calls itself.
  oxc: {
    jsx: { runtime: "automatic" },
  },
  resolve: {
    // Same "@/..." shortcut as tsconfig.json, so tests can import app code.
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
});
