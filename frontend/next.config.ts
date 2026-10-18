import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle (.next/standalone) that the packaged
  // Electron app launches locally. Also fine for `next dev` / `next start`.
  output: "standalone",
};

export default nextConfig;
