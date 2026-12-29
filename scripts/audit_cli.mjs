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

async function fetchWithCap(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const text = await res.text();
  if (text.length > 524288) throw new Error(`Payload exceeds 512 KB cap at ${url}`);
  return { ok: res.ok, status: res.status, text, acao: res.headers.get("access-control-allow-origin") || "" };
}

const mRes = await fetchWithCap(manifestUrl);
if (!mRes.ok) {
  console.error(`FAIL: Could not fetch ${manifestUrl} (HTTP ${mRes.status})`);
  process.exit(1);
}
const manifest = JSON.parse(mRes.text);
const baseDir = new URL("./", manifestUrl).href;

let nText = "";
let network = null;
let nAcao = mRes.acao;
if (manifest?.networks?.[0]?.hocon) {
  const nRes = await fetchWithCap(new URL(manifest.networks[0].hocon, baseDir).href);
  if (nRes.ok) {
    nText = nRes.text;
    nAcao = nRes.acao;
    network = JSON.parse(nText);
  }
}

let agentFacts = null;
try {
  const fUrl = manifest["x-agent-facts-url"]
    ? new URL(manifest["x-agent-facts-url"], baseDir).href
    : new URL("/.well-known/agent-facts.json", new URL(manifestUrl).origin).href;
  const fRes = await fetchWithCap(fUrl);
  if (fRes.ok) agentFacts = JSON.parse(fRes.text);
} catch {
  agentFacts = null;
}

const audit = await SecurityEngine.analyzeBundle({
  targetUrl: manifestUrl,
  manifestText: mRes.text,
  manifest,
  networkText: nText,
  network,
  agentFacts,
  corsHeaderManifest: mRes.acao,
  corsHeaderNetwork: nAcao,
});

const mandate = SecurityEngine.evaluateMandate(
  audit,
  { maxAmount: opts.maxAmount, allowedCategories: [opts.category], requireAgentFacts: Boolean(agentFacts), requirePinnedHash: Boolean(agentFacts) },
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
