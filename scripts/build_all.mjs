// Builds both WWAW v0.3 agent sites using the official build_network.mjs script,
// then generates authentic Ed25519-signed AgentFacts pinned to final artifact hashes.

import { execFileSync } from "node:child_process";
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
