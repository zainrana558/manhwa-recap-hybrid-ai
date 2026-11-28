import type { NextConfig } from "next";

const isStaticHostingExport = process.env.NEXT_STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  output: isStaticHostingExport ? "export" : "standalone",
  distDir: isStaticHostingExport ? "out-hosting" : ".next",
  outputFileTracingExcludes: {
    "*": [
      "pipeline/**",
      "mini-services/*/models/**",
      "mini-services/*/.venv/**",
      ".venv/**",
      "data/**",
      "db/**",
      "logs/**",
      "examples/**",
      "agent-ctx/**",
      "**/*.mp4",
      "**/*.onnx",
      "**/*.log",
      "**/*.tar",
      "**/*.zip",
      ".next/cache/**",
      "node_modules/@next/swc-*/**",
    ],
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  images: {
    unoptimized: isStaticHostingExport,
  },
};

export default nextConfig;
