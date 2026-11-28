#!/usr/bin/env node
/**
 * Builds a clean static bundle in ./out-hosting for Firebase Hosting (`https://<project>.web.app`)
 * while preserving `src/app/api` for full-stack Node/Bun standalone deployments.
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const apiDir = path.join(root, "src", "app", "api");
const stashDir = path.join(root, ".api-hosting-stash");
const outDir = path.join(root, "out-hosting");

if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}

const hadApi = fs.existsSync(apiDir);
if (hadApi) {
  if (fs.existsSync(stashDir)) fs.rmSync(stashDir, { recursive: true, force: true });
  fs.renameSync(apiDir, stashDir);
}

try {
  const nextCli = path.join(root, "node_modules", "next", "dist", "bin", "next");
  execSync(`"${process.execPath}" "${nextCli}" build`, {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_STATIC_EXPORT: "1",
    },
  });
  console.log("Static Firebase Hosting bundle generated at ./out-hosting");
} finally {
  if (hadApi && fs.existsSync(stashDir)) {
    fs.renameSync(stashDir, apiDir);
  }
}
