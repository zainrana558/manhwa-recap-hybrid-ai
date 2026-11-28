#!/usr/bin/env node
/**
 * Automated End-to-End Firebase + Method 1 Service Account Provisioner
 * for Manhwa Recap Hybrid AI Studio (#BuildHybridAI 2026).
 *
 * Usage:
 *   node scripts/provision-firebase.mjs [projectId] [saKeyOutputPath]
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const requestedProjectId = process.argv[2] || "manhwa-hybrid-ai-2026";
const saKeyOutPath =
  process.argv[3] ||
  path.join(os.tmpdir(), `${requestedProjectId}-service-account.json`);

function run(cmd, opts = {}) {
  console.log(`\n$ ${cmd}`);
  return execSync(cmd, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...opts,
  }).trim();
}

function getFirebaseAccessToken() {
  const cfgPath = path.join(
    os.homedir(),
    ".config",
    "configstore",
    "firebase-tools.json"
  );
  if (!fs.existsSync(cfgPath)) {
    throw new Error(
      `Firebase CLI configstore not found at ${cfgPath}. Run 'npx -y firebase-tools@latest login' first.`
    );
  }
  // Trigger a lightweight CLI command first so firebase-tools refreshes any expired access_token!
  run("npx -y firebase-tools@latest projects:list --json");
  const raw = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
  const token = raw?.tokens?.access_token;
  if (!token) {
    throw new Error("Could not read tokens.access_token from firebase-tools.json");
  }
  return token;
}

async function gcpFetch(url, token, method = "GET", body = undefined) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, json };
}

async function main() {
  console.log("=== 1. Verifying Firebase CLI Auth & Resolving Project ===");
  let projectId = requestedProjectId;
  const listOut = JSON.parse(run("npx -y firebase-tools@latest projects:list --json"));
  const existingProjects = listOut?.result || [];
  let found = existingProjects.find((p) => p.projectId === projectId);

  if (!found) {
    try {
      run(
        `npx -y firebase-tools@latest projects:create ${projectId} --display-name "Manhwa Hybrid AI 2026"`
      );
    } catch (e) {
      const suffix = Math.floor(1000 + Math.random() * 9000);
      projectId = `manhwa-hybrid-ai-${suffix}`;
      console.log(`Primary ID unavailable, creating ${projectId}...`);
      run(
        `npx -y firebase-tools@latest projects:create ${projectId} --display-name "Manhwa Hybrid AI 2026"`
      );
    }
  } else {
    console.log(`Using existing project: ${projectId}`);
  }

  const token = getFirebaseAccessToken();

  console.log(`=== 2. Enabling Firebase AI Logic & Core GCP APIs on ${projectId} ===`);
  const apis = [
    "serviceusage.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "iam.googleapis.com",
    "firebase.googleapis.com",
    "firebaseai.googleapis.com",
    "generativelanguage.googleapis.com",
    "firestore.googleapis.com",
    "firebaseremoteconfig.googleapis.com",
    "firebaseappcheck.googleapis.com",
    "identitytoolkit.googleapis.com",
    "firebasehosting.googleapis.com",
  ];

  const enableRes = await gcpFetch(
    `https://serviceusage.googleapis.com/v1/projects/${projectId}/services:batchEnable`,
    token,
    "POST",
    { serviceIds: apis }
  );
  console.log("batchEnable status:", enableRes.status);
  // Wait briefly for API propagation
  await new Promise((r) => setTimeout(r, 8000));

  console.log("=== 3. Initializing Firebase Authentication (Anonymous Sign-In) ===");
  await gcpFetch(
    `https://identitytoolkit.googleapis.com/v2/projects/${projectId}/identityPlatform:initializeAuth`,
    token,
    "POST",
    {}
  );
  const authPatch = await gcpFetch(
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${projectId}/config?updateMask=signIn.anonymous.enabled`,
    token,
    "PATCH",
    {
      signIn: {
        anonymous: {
          enabled: true,
        },
      },
    }
  );
  console.log("Anonymous Auth status:", authPatch.status);

  console.log("=== 4. Provisioning Cloud Firestore (default) Database ===");
  try {
    run(
      `npx -y firebase-tools@latest firestore:databases:create "(default)" --location nam5 --project ${projectId}`
    );
  } catch (e) {
    console.log("Firestore database already exists or provisioning in progress.");
  }

  console.log("=== 5. Creating/Fetching Firebase Web App SDK Config ===");
  const appsJson = JSON.parse(
    run(`npx -y firebase-tools@latest apps:list WEB --json --project ${projectId}`)
  );
  let webApp = (appsJson?.result || [])[0];
  if (!webApp) {
    const created = JSON.parse(
      run(
        `npx -y firebase-tools@latest apps:create WEB "Manhwa Recap Hybrid AI Web" --json --project ${projectId}`
      )
    );
    webApp = created?.result;
  }
  const sdkRaw = JSON.parse(
    run(
      `npx -y firebase-tools@latest apps:sdkconfig WEB ${webApp.appId} --json --project ${projectId}`
    )
  );
  const sdkConfig = sdkRaw?.result?.sdkConfig;
  if (!sdkConfig?.apiKey) {
    throw new Error("Failed to retrieve Firebase Web App sdkConfig");
  }
  console.log("Retrieved sdkConfig for appId:", sdkConfig.appId);

  console.log("=== 6. Creating Method 1 Service Account & IAM Bindings ===");
  const saId = "github-ci-deployer";
  const saEmail = `${saId}@${projectId}.iam.gserviceaccount.com`;

  await gcpFetch(
    `https://iam.googleapis.com/v1/projects/${projectId}/serviceAccounts`,
    token,
    "POST",
    {
      accountId: saId,
      serviceAccount: {
        displayName: "GitHub Actions & CLI Deployer (Method 1)",
      },
    }
  );

  // Fetch current IAM policy & add roles/firebase.admin + roles/serviceusage.serviceUsageAdmin
  const getIam = await gcpFetch(
    `https://cloudresourcemanager.googleapis.com/v1/projects/${projectId}:getIamPolicy`,
    token,
    "POST",
    {}
  );
  if (getIam.ok && getIam.json?.bindings) {
    const policy = getIam.json;
    const neededRoles = [
      "roles/firebase.admin",
      "roles/serviceusage.serviceUsageAdmin",
      "roles/datastore.owner",
    ];
    for (const role of neededRoles) {
      let binding = policy.bindings.find((b) => b.role === role);
      const member = `serviceAccount:${saEmail}`;
      if (!binding) {
        policy.bindings.push({ role, members: [member] });
      } else if (!binding.members.includes(member)) {
        binding.members.push(member);
      }
    }
    const setIam = await gcpFetch(
      `https://cloudresourcemanager.googleapis.com/v1/projects/${projectId}:setIamPolicy`,
      token,
      "POST",
      { policy }
    );
    console.log("IAM role binding status:", setIam.status);
  }

  // Generate JSON key for Service Account
  const keyRes = await gcpFetch(
    `https://iam.googleapis.com/v1/projects/${projectId}/serviceAccounts/${encodeURIComponent(
      saEmail
    )}/keys`,
    token,
    "POST",
    {
      privateKeyType: "TYPE_GOOGLE_CREDENTIALS_FILE",
    }
  );

  if (!keyRes.ok || !keyRes.json?.privateKeyData) {
    throw new Error(
      `Failed to create Service Account key (${keyRes.status}): ${JSON.stringify(
        keyRes.json
      )}`
    );
  }

  const decodedKeyJson = Buffer.from(keyRes.json.privateKeyData, "base64").toString(
    "utf8"
  );
  fs.writeFileSync(saKeyOutPath, decodedKeyJson, { mode: 0o600 });
  console.log(`Saved Service Account JSON (outside git) to: ${saKeyOutPath}`);

  const summary = {
    projectId,
    saEmail,
    saKeyOutPath,
    sdkConfig,
  };
  fs.writeFileSync(
    `${saKeyOutPath}.summary.json`,
    JSON.stringify(summary, null, 2),
    "utf8"
  );
  console.log("=== PROVISION_COMPLETE ===");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error("Provisioning failed:", err);
  process.exit(1);
});
