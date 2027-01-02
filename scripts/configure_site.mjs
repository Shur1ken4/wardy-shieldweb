// One-command helper to switch Wardy ShieldWeb + Meridian Market between local
// dev URLs and production HTTPS URLs, and/or rebrand the ShieldWeb display name.
//
// Usage:
//   node scripts/configure_site.mjs \
//     --shieldweb-url https://shieldweb.example \
//     --merchant-url https://meridian.example \
//     --brand "New Name"
//
// After updating references, it runs scripts/build_all.mjs to rebuild networks
// and re-sign Ed25519 AgentFacts pinned to the updated SHA-256 hashes.

import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

function parseArgs(argv) {
  const opts = { shieldwebUrl: null, merchantUrl: null, brand: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--shieldweb-url" && argv[i + 1]) opts.shieldwebUrl = argv[++i].replace(/\/+$/, "");
    else if (a === "--merchant-url" && argv[i + 1]) opts.merchantUrl = argv[++i].replace(/\/+$/, "");
    else if (a === "--brand" && argv[i + 1]) opts.brand = argv[++i].trim();
  }
  return opts;
}

async function replaceInFile(relPath, replacements) {
  const abs = path.join(ROOT, relPath);
  let text = await readFile(abs, "utf8");
  let changed = false;
  for (const [from, to] of replacements) {
    if (from && to && from !== to && text.includes(from)) {
      text = text.replaceAll(from, to);
      changed = true;
    }
  }
  if (changed) {
    await writeFile(abs, text, "utf8");
    console.log(`Updated: ${relPath}`);
  }
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.shieldwebUrl && !opts.merchantUrl && !opts.brand) {
  console.log("Pass --shieldweb-url, --merchant-url, and/or --brand.");
  process.exit(0);
}

// Detect current configured origins from manifests so re-runs stay idempotent.
const swManifest = JSON.parse(await readFile(path.join(ROOT, "shieldweb/agent-manifest.json"), "utf8"));
const mmManifest = JSON.parse(await readFile(path.join(ROOT, "demo-merchant/agent-manifest.json"), "utf8"));
const oldMerchantOrigin = swManifest.allowed_peers?.[0] || "http://localhost:8081";
const oldShieldOrigin = mmManifest.allowed_peers?.[0] || "http://127.0.0.1:8080";
const oldBrand = swManifest.brand || "Wardy ShieldWeb";

const urlReps = [];
if (opts.shieldwebUrl) {
  urlReps.push([oldShieldOrigin, opts.shieldwebUrl]);
}
if (opts.merchantUrl) {
  urlReps.push([oldMerchantOrigin, opts.merchantUrl]);
}

const brandReps = opts.brand ? [[oldBrand, opts.brand]] : [];

const allTargets = [
  "shieldweb/agent-manifest.json",
  "shieldweb/wardy_shieldweb.hocon",
  "shieldweb/script.js",
  "shieldweb/site.js",
  "shieldweb/index.html",
  "shieldweb/replay-scenarios.js",
  "shieldweb/otari-routing-policy.json",
  "shieldweb/bridge/bridge-actions.js",
  "demo-merchant/agent-manifest.json",
  "demo-merchant/meridian_market.hocon",
  "demo-merchant/script.js",
  "demo-merchant/site.js",
  "demo-merchant/index.html",
  "scripts/generate_agent_facts.mjs",
];

for (const rel of allTargets) {
  await replaceInFile(rel, [...urlReps, ...brandReps]);
}

if (opts.shieldwebUrl || opts.merchantUrl) {
  const swHost = opts.shieldwebUrl ? new URL(opts.shieldwebUrl).host : null;
  const mmHost = opts.merchantUrl ? new URL(opts.merchantUrl).host : null;
  const oldSwHost = new URL(oldShieldOrigin).host;
  const oldMmHost = new URL(oldMerchantOrigin).host;
  // No trailing colon: the issuer is the bare did:web:<host> and must follow the address too.
  await replaceInFile("scripts/generate_agent_facts.mjs", [
    swHost ? [`did:web:${oldSwHost}`, `did:web:${swHost}`] : [null, null],
    mmHost ? [`did:web:${oldMmHost}`, `did:web:${mmHost}`] : [null, null],
  ]);
  await replaceInFile("demo-merchant/scenarios/spoofed-agent-facts.json", [
    mmHost ? [`did:web:${oldMmHost}:`, `did:web:${mmHost}:`] : [null, null],
  ]);
}

console.log("\nRebuilding both networks & re-signing Ed25519 AgentFacts...");
execFileSync(process.execPath, [path.join(ROOT, "scripts/build_all.mjs")], { stdio: "inherit" });
