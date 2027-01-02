// Signs each site's AgentFacts with that site's own permanent Ed25519 key, pinned to the
// exact SHA-256 digests of its built agent-manifest.json and .network.json. Also writes the
// optional A2A agent-card.json files.
//
// The private keys live outside Git, in .signing-keys/<site>.key, or in the environment
// variables WARDY_SIGNING_KEY_SHIELDWEB and WARDY_SIGNING_KEY_DEMO_MERCHANT.
// A changed key looks like a hijacked site to everyone who trusted the old one, so this
// script never changes a key by itself.
//
//   node scripts/generate_agent_facts.mjs            sign again if a file changed
//   node scripts/generate_agent_facts.mjs --new-key  create the keys, or replace them on purpose

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { SecurityEngine } from "../shieldweb/security-engine.js";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

const KEY_DIR = path.join(ROOT, ".signing-keys");

const SITES = [
  {
    dir: path.join(ROOT, "shieldweb"),
    origin: "https://wardy-shieldweb.vercel.app",
    did: "did:web:wardy-shieldweb.vercel.app:wardy_shieldweb",
    issuer: "did:web:wardy-shieldweb.vercel.app",
    brand: "Wardy ShieldWeb",
    owner: "Wardy Security Lab (Open Agentic Web Demo)",
    networkFile: "wardy_shieldweb.network.json",
    networkName: "wardy_shieldweb",
    description: "Pre-transaction trust firewall and adversarial 4-agent auditor for WWAW v0.3 sites.",
    capabilities: [
      "wwaw-v0.3-audit",
      "owasp-asi01-asi10-scan",
      "ed25519-agentfacts-verify",
      "sha256-hash-pinning",
      "delegated-mandate-enforcement",
    ],
  },
  {
    dir: path.join(ROOT, "demo-merchant"),
    origin: "https://wardy-meridian-market.vercel.app",
    did: "did:web:wardy-meridian-market.vercel.app:meridian_market",
    issuer: "did:web:wardy-meridian-market.vercel.app",
    brand: "Meridian Market",
    owner: "Meridian Market Reference Storefront (Open Agentic Web Demo)",
    networkFile: "meridian_market.network.json",
    networkName: "meridian_market",
    description: "Conforming demo merchant selling hardware security gear with opt-in security sandbox fixtures.",
    capabilities: [
      "catalog-read-bridge",
      "demo-cart",
      "human-confirmed-demo-checkout",
    ],
  },
];

async function readIfPresent(file) {
  try {
    return await readFile(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

// Returns the site's private JWK. Never prints key material, also not in errors.
async function loadKey(site, { keyDir, env }) {
  const name = path.basename(site.dir);
  const variable = `WARDY_SIGNING_KEY_${name.replace(/\W/g, "_").toUpperCase()}`;
  const file = path.join(keyDir, `${name}.key`);
  const fromEnv = env[variable];
  const text = fromEnv || await readIfPresent(file);
  if (!text) return { jwk: null, file, variable };
  let jwk = null;
  try {
    jwk = JSON.parse(text);
  } catch {
    // Reported below
  }
  if (jwk?.kty !== "OKP" || jwk.crv !== "Ed25519" || !jwk.x || !jwk.d) {
    throw new Error(`${fromEnv ? variable : file} is not a valid Ed25519 private key.`);
  }
  return { jwk, file, variable, fromEnv: Boolean(fromEnv) };
}

async function createKey(file) {
  const pair = await globalThis.crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const { kty, crv, x, d } = await globalThis.crypto.subtle.exportKey("jwk", pair.privateKey);
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  // Keep the replaced key: without it, going back is impossible.
  if (await readIfPresent(file)) await rename(file, file.replace(/\.key$/, `.${Date.now()}.old.key`));
  await writeFile(file, `${JSON.stringify({ kty, crv, x, d })}\n`, { mode: 0o600, flag: "wx" });
  return { kty, crv, x, d };
}

export async function signAgentFacts(site, { keyDir = KEY_DIR, env = process.env, newKey = false } = {}) {
  const manifestText = await readFile(path.join(site.dir, "agent-manifest.json"), "utf8");
  const networkText = await readFile(path.join(site.dir, site.networkFile), "utf8");
  const manifestSha256 = await SecurityEngine.sha256Hex(manifestText);
  const networkSha256 = await SecurityEngine.sha256Hex(networkText);
  const subject = {
    id: site.did,
    origin: site.origin,
    network: site.networkName,
    brand: site.brand,
    owner: site.owner,
    specProfile: "WWAW-MVP-0.3",
    capabilities: site.capabilities,
    pinnedManifestSha256: manifestSha256,
    pinnedNetworkSha256: networkSha256,
  };
  const check = (facts) => SecurityEngine.verifyAgentFacts({ facts, manifestSha256, networkSha256, expectedOrigin: site.origin });

  const factsFile = path.join(site.dir, ".well-known/agent-facts.json");
  const publishedText = await readIfPresent(factsFile);
  const published = publishedText ? JSON.parse(publishedText) : null;
  if (published && !newKey) {
    const same = published.issuer === site.issuer
      && SecurityEngine.canonicalJson(published.credentialSubject) === SecurityEngine.canonicalJson(subject);
    if (same && (await check(published)).signatureValid) {
      console.log(`${site.brand}: nothing changed, signature kept.`);
      return "unchanged";
    }
  }

  const key = await loadKey(site, { keyDir, env });
  if (newKey) {
    if (key.fromEnv) throw new Error(`${site.brand}: remove ${key.variable} first. --new-key only replaces key files.`);
    key.jwk = await createKey(key.file);
  }
  if (!key.jwk) {
    throw new Error(`${site.brand}: its files changed, but there is no signing key. Put your key in ${key.file} or ${key.variable}. Only if you never had one, or lost it, run this with --new-key.`);
  }
  if (!newKey && published && published.publicKeyJwk?.x !== key.jwk.x) {
    throw new Error(`${site.brand}: this key is not the one the site was signed with. Use the original key. Visitors who trusted the site would get a hijack warning.`);
  }
  const { kty, crv, x } = key.jwk;
  const publicKeyJwk = { kty, crv, x };
  const privateKey = await globalThis.crypto.subtle.importKey("jwk", { kty, crv, x, d: key.jwk.d }, { name: "Ed25519" }, false, ["sign"]);
  const created = new Date().toISOString();

  const unsigned = {
    "@context": [
      "https://www.w3.org/ns/credentials/v2",
      "https://worldwideagenticweb.org/context/v1",
    ],
    type: ["VerifiableCredential", "AgentFacts"],
    issuer: site.issuer,
    issuanceDate: created,
    credentialSubject: subject,
    publicKeyJwk,
  };

  const payloadBytes = new TextEncoder().encode(SecurityEngine.canonicalJson(unsigned));
  const sigBytes = await globalThis.crypto.subtle.sign("Ed25519", privateKey, payloadBytes);

  const signed = {
    ...unsigned,
    proof: {
      type: "Ed25519Signature2020",
      created,
      verificationMethod: `${site.did}#key-1`,
      proofValue: SecurityEngine.bytesToBase64(new Uint8Array(sigBytes)),
    },
  };

  const result = await check(signed);
  if (!result.signatureValid) throw new Error(`${site.brand}: the new signature does not verify. Nothing was written.`);

  const wellKnownDir = path.join(site.dir, ".well-known");
  await mkdir(wellKnownDir, { recursive: true });
  await writeFile(path.join(wellKnownDir, "agent-facts.json"), JSON.stringify(signed, null, 2) + "\n", "utf8");

  // Optional A2A Agent Card (Spec §3.3)
  const agentCard = {
    name: site.brand,
    description: site.description,
    url: `${site.origin}/${site.networkName}`,
    version: "1.0.0",
    capabilities: {
      streaming: true,
      pushNotifications: false,
      stateTransitionHistory: false,
    },
    skills: site.capabilities.map((cap) => ({
      id: cap,
      name: cap,
      description: `${site.brand} capability: ${cap}`,
    })),
    authentication: {
      schemes: ["byok-browser-router"],
    },
  };
  await writeFile(path.join(wellKnownDir, "agent-card.json"), JSON.stringify(agentCard, null, 2) + "\n", "utf8");

  console.log(`Signed ${site.brand} with key ${result.keyThumbprint.slice(0, 12)}…`);
  return "signed";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const newKey = process.argv.includes("--new-key");
  try {
    for (const site of SITES) await signAgentFacts(site, { newKey });
    if (newKey) console.log(`\nKeys saved in ${KEY_DIR}\nBack up this folder in a password manager now. Never commit or share it.`);
  } catch (err) {
    console.error(`Not signed. ${err.message}`);
    process.exitCode = 1;
  }
}
