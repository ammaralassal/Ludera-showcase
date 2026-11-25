// ESLint flat config. `next lint` is deprecated in Next 15.5, so `pnpm run lint`
// runs `eslint .` with Next's shared config (loaded through FlatCompat because
// eslint-config-next 15 still ships in the old eslintrc format).
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "dist/**",
      ".open-next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      // Electron packaging output
      "electron/dist/**",
      "release/**",
      // Playwright output
      "playwright-report/**",
      "test-results/**",
      "e2e-screenshots/**",
      "e2e-publish/**",
      "blob-report/**",
    ],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // Electron and build scripts run in Node as CommonJS, so require() is correct there.
    files: ["electron/**/*.js", "scripts/**/*.js"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
];

export default config;
