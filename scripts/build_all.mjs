// Builds both WWAW v0.3 agent sites using the official build_network.mjs script,
// then generates authentic Ed25519-signed AgentFacts pinned to final artifact hashes.

import { execFileSync } from "node:child_process";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const BUILD_SCRIPT = path.join(ROOT, "ref-agentic-web/skills/agentify-website/scripts/build_network.mjs");

const targets = [
  {
    name: "Meridian Market",
    hocon: path.join(ROOT, "demo-merchant/meridian_market.hocon"),
    manifest: path.join(ROOT, "demo-merchant/agent-manifest.json"),
  },
  {
    name: "Wardy ShieldWeb",
    hocon: path.join(ROOT, "shieldweb/wardy_shieldweb.hocon"),
    manifest: path.join(ROOT, "shieldweb/agent-manifest.json"),
  },
];

// Vendor the <shieldweb-badge> + engine into Meridian Market so the badge loads same-origin
// (no partner contact before visitor consent, WWAW Spec §3.2 / check_site P5).
console.log("\n=== Vendoring <shieldweb-badge> into Meridian Market ===");
await mkdir(path.join(ROOT, "demo-merchant/embed"), { recursive: true });
await copyFile(path.join(ROOT, "shieldweb/security-engine.js"), path.join(ROOT, "demo-merchant/security-engine.js"));
await copyFile(path.join(ROOT, "shieldweb/embed/shieldweb-badge.js"), path.join(ROOT, "demo-merchant/embed/shieldweb-badge.js"));

for (const t of targets) {
  console.log(`\n=== Building ${t.name} ===`);
  execFileSync(process.execPath, [BUILD_SCRIPT, t.hocon, "--manifest", t.manifest], {
    stdio: "inherit",
  });
}

console.log("\n=== Signing Ed25519 AgentFacts + SHA-256 Pinning ===");
execFileSync(process.execPath, [path.join(ROOT, "scripts/generate_agent_facts.mjs")], {
  stdio: "inherit",
});

console.log("\n=== Verifying Built Networks (--check) ===");
for (const t of targets) {
  execFileSync(process.execPath, [BUILD_SCRIPT, t.hocon, "--manifest", t.manifest, "--check"], {
    stdio: "inherit",
  });
}
