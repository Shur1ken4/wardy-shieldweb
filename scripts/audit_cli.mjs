#!/usr/bin/env node
// Wardy ShieldWeb standalone CLI & CI/CD security gate for Open Agentic Websites (WWAW v0.3).
// Usage:
//   node scripts/audit_cli.mjs https://wardy-meridian-market.vercel.app [--max-amount 100] [--category security-hardware] [--json]

import { SecurityEngine } from "../shieldweb/security-engine.js";

function parseCli(argv) {
  const opts = { url: null, maxAmount: 100, category: "security-hardware", json: false, failOnReview: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--max-amount" && argv[i + 1]) opts.maxAmount = Number(argv[++i]);
    else if (a === "--category" && argv[i + 1]) opts.category = argv[++i];
    else if (a === "--json") opts.json = true;
    else if (a === "--fail-on-review") opts.failOnReview = true;
    else if (!a.startsWith("--") && !opts.url) opts.url = a;
  }
  return opts;
}

const opts = parseCli(process.argv.slice(2));
if (!opts.url) {
  console.error("Usage: node scripts/audit_cli.mjs <https://agentic-site-url> [--max-amount 100] [--json] [--fail-on-review]");
  process.exit(2);
}

const manifestUrl = opts.url.endsWith(".json")
  ? opts.url
  : `${opts.url.replace(/\/+$/, "")}/agent-manifest.json`;

let bundle;
try {
  // Outside a browser, CORS isn't enforced, so report the header exactly as the site sent it.
  bundle = await SecurityEngine.collectBundle(manifestUrl, async (url) => {
    const res = await SecurityEngine.fetchCapped(url);
    return { ...res, acao: res.allowOrigin || "" };
  });
} catch (err) {
  console.error(`FAIL: Could not audit ${manifestUrl} (${err.message})`);
  process.exit(1);
}
const audit = await SecurityEngine.analyzeBundle(bundle);

const mandate = SecurityEngine.evaluateMandate(
  audit,
  { maxAmount: opts.maxAmount, allowedCategories: [opts.category], requireAgentFacts: true, requirePinnedHash: true },
  audit.simulatedAmount ?? 0,
  opts.category,
);

if (opts.json) {
  console.log(JSON.stringify({ audit, mandate }, null, 2));
} else {
  console.log(`Wardy ShieldWeb CLI Audit: ${audit.targetUrl}`);
  console.log(`Verdict: ${audit.verdict} (${audit.trustScore}/100) · Findings: ${audit.findings.length}`);
  console.log(`Manifest SHA-256: ${audit.hashes.manifestSha256}`);
  console.log(`Network  SHA-256: ${audit.hashes.networkSha256}`);
  console.log(`AgentFacts Ed25519: ${audit.identity.signatureValid ? `VALID (key=${audit.identity.keyThumbprint})` : (audit.identity.present ? "INVALID" : "MISSING")}`);
  console.log(`Solana Anchor Memo: ${SecurityEngine.buildSolanaAnchorMemo(audit)}`);
  for (const f of audit.findings) {
    console.log(`  [${f.severity.toUpperCase()}] ${f.id} (${f.owasp}): ${f.title}`);
  }
}

if (audit.verdict === "BLOCK" || (opts.failOnReview && audit.verdict !== "ALLOW")) {
  process.exit(1);
}
