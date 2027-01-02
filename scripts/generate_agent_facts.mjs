// Generates authentic WebCrypto Ed25519-signed AgentFacts JSON-LD credentials
// pinned to the exact SHA-256 digests of each site's built agent-manifest.json
// and resolved .network.json, plus optional A2A agent-card.json files.
// Private signing keys remain ephemeral in memory and are NEVER written to disk.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { SecurityEngine } from "../shieldweb/security-engine.js";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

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

async function signAgentFacts(site) {
  const manifestText = await readFile(path.join(site.dir, "agent-manifest.json"), "utf8");
  const networkText = await readFile(path.join(site.dir, site.networkFile), "utf8");
  const manifestSha256 = await SecurityEngine.sha256Hex(manifestText);
  const networkSha256 = await SecurityEngine.sha256Hex(networkText);

  const keyPair = await globalThis.crypto.subtle.generateKey(
    { name: "Ed25519" },
    false,
    ["sign", "verify"],
  );
  const publicKeyJwk = await globalThis.crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const keyThumbprint = await SecurityEngine.jwkThumbprint(publicKeyJwk);
  const created = new Date().toISOString();

  const unsigned = {
    "@context": [
      "https://www.w3.org/ns/credentials/v2",
      "https://worldwideagenticweb.org/context/v1",
    ],
    type: ["VerifiableCredential", "AgentFacts"],
    issuer: site.issuer,
    issuanceDate: created,
    credentialSubject: {
      id: site.did,
      origin: site.origin,
      network: site.networkName,
      brand: site.brand,
      owner: site.owner,
      specProfile: "WWAW-MVP-0.3",
      capabilities: site.capabilities,
      pinnedManifestSha256: manifestSha256,
      pinnedNetworkSha256: networkSha256,
    },
    publicKeyJwk,
  };

  const payloadBytes = new TextEncoder().encode(SecurityEngine.canonicalJson(unsigned));
  const sigBytes = await globalThis.crypto.subtle.sign("Ed25519", keyPair.privateKey, payloadBytes);

  const signed = {
    ...unsigned,
    proof: {
      type: "Ed25519Signature2020",
      created,
      verificationMethod: `${site.did}#key-1`,
      proofValue: SecurityEngine.bytesToBase64(new Uint8Array(sigBytes)),
    },
  };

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

  console.log(`Signed ${site.brand}: manifest=${manifestSha256.slice(0, 12)}… network=${networkSha256.slice(0, 12)}…`);
}

for (const site of SITES) {
  await signAgentFacts(site);
}
