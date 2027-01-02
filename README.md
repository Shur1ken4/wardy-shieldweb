# Wardy ShieldWeb (v11.0)

**The firewall between your AI and the web — browser-native cryptographic passport verifier, prompt-injection blocker, and 4-agent adversarial security auditor for the Open Agentic Web (WWAW MVP Profile v0.3).**

Built for the **Cognizant Open Agentic Web Challenge** using two live, independent, cross-origin conforming agentic websites over HTTPS:

1. **`shieldweb/` — Wardy ShieldWeb (`https://wardy-shieldweb.vercel.app`)**:
   - **Visual-First Consumer UX with Progressive Disclosure:** Clean warm-stone editorial design (`Plus Jakarta Sans` + `Inter` + `JetBrains Mono`), free-floating 3D Block-Assembled Wardy Shield reacting live to verdicts, **self-playing story** (`story-player.js`) where a store page is X-rayed, its hidden command reaches the AI, and Wardy then blocks it, bare-domain URL safety scanner, plain-English **Ordinary AI vs. Protected by Wardy** comparison, and single-open FAQ — with full cryptographic inspection and red-team lab tucked cleanly into an expandable drawer for security auditors and judges.
   - **4-Agent Adversarial Neuro SAN Network:** `shieldweb_coordinator`, `manifest_auditor`, `injection_prosecutor`, and `policy_defender` running on the unmodified official WWAW runtime + hosted **Mozilla Otari** (`https://wardy-shieldweb.vercel.app/wardy_shieldweb.network.json`).
   - **WebCrypto Cryptography:** Ed25519 `AgentFacts` verification, **RFC 7638 JWK SHA-256 TOFU Public-Key Pinning** (catches hijacked peers even if an attacker generates a new Ed25519 keypair and validly re-signs), SHA-256 artifact hash pinning, **Ed25519-signed monotonically attenuatable Delegation Mandates** (`€100 → €55` valid; `€100 → €449` cryptographically rejected), non-extractable (`extractable: false`) session Ed25519 signing keys, and an **Ed25519-signed, SHA-256 hash-chained Verdict Ledger** sealing raw signature receipts into WWAW private `sly_data`.
   - **Multi-Hop Supply-Chain Blast Radius & Private Buyer Vault (Spec §4 & §5):** Crawls peer hops into a live SVG trust-boundary graph, isolates private buyer reserve ceilings and canary honeywords outside LLM tool state, and inspects every cross-origin peer request before opening a Consent Card (`<140`-char truncation limit, zero API keys, zero PII, zero Unicode Tags, zero Private Vault leaks).
   - **11-Rule Deterministic Scanner (`OWASP ASI01–ASI09` + WWAW Spec §4/§5/§7):** Catches direct & indirect prompt overrides, zero-click Markdown image query exfiltration, Plane-14 Unicode Tag (`U+E0000–U+E007F`) ASCII smuggling, BiDi Trojan Source (`\u202E`), Base64 & URL-percent-encoded payloads, `javascript:`/`data:text/html` URIs, `__proto__` prototype pollution, `publisher_funded == byok_router` BYOK key-leak traps, wildcard `sly_data`, open peer policies, and fail-closed spending mandate violations.
   - **Callable Public Peer Oracle (`bridge/bridge-actions.js`):** Shares three stateless read-only actions (`get_shield_state`, `get_owasp_rules`, `inspect_artifact_text`, `callerOrigins: ["*"]`) with every site on the Open Agentic Web.
   - **Reusable Ecosystem Kit:** Zero-dependency 1-line Shadow DOM Web Component (`<shieldweb-badge>`, `/embed/shieldweb-badge.js`), 1-click in-browser `AgentFacts` signer / hardened `vercel.json` patch / `shieldweb.lock.json` exporter, and standalone Node 22+ CI/CD security gate (`scripts/audit_cli.mjs`).
2. **`demo-merchant/` — Meridian Market (`https://wardy-meridian-market.vercel.app`)**:
   - Independent hardware-security storefront (`https://wardy-meridian-market.vercel.app/meridian_market.network.json`) embedding `<shieldweb-badge>` live in its navbar (dynamically re-verifying as you toggle normal vs. simulated trap modes), calling Wardy ShieldWeb across origins after consent, gating demo orders behind native browser confirmation (`effect: "irreversible"`), and serving opt-in educational attack fixtures under `./scenarios/`.

## Architecture

```mermaid
flowchart LR
  User["Visitor Browser (BYO Key / Mozilla Otari)"] --> Vault["Private Buyer Vault +<br/>140-Char Egress Firewall"]
  User --> Coord["shieldweb_coordinator<br/>(Transaction Risk Judge)"]
  Coord --> Auditor["manifest_auditor<br/>(CORS + SHA-256 + Ed25519 + TOFU Key Pin)"]
  Coord --> Pros["injection_prosecutor<br/>(OWASP ASI01–09 + Unicode Tags + Base64)"]
  Coord --> Def["policy_defender<br/>(Signed Attenuatable Mandate + Fixes)"]
  Coord -- "Egress Guard + Consent Card" --> Peer["Meridian Market<br/>(wardy-meridian-market.vercel.app)"]
  Auditor -- "8s / 512KB / SSRF-Guarded CORS" --> PeerFiles["agent-manifest.json<br/>.network.json<br/>/.well-known/agent-facts.json"]
  Coord --> Confirm["Browser Confirmation Dialog<br/>(Hash-Chained Ed25519 Ledger + sly_data)"]
```

## Reusable 1-Line Web Component & CI CLI

```html
<!-- Embed live Ed25519 + SHA-256 + OWASP verification on any Open Agentic Website -->
<script type="module" src="./embed/shieldweb-badge.js"></script>
<shieldweb-badge src="./agent-manifest.json"></shieldweb-badge>
```

```bash
# Zero-dependency Node 22+ CLI / GitHub Actions security gate
node scripts/audit_cli.mjs https://wardy-meridian-market.vercel.app --max-amount 100 --fail-on-review
node scripts/audit_cli.mjs https://wardy-shieldweb.vercel.app --max-amount 100 --fail-on-review
```

## Run & Test Locally (Node.js 22+, Zero Dependencies)

```bash
# 1. Build both networks, vendor badge, & sign Ed25519 AgentFacts
node scripts/build_all.mjs

# 2. Run all unit + adversarial red-team tests
node --test "shieldweb/tests/*.test.mjs"

# 3. Serve both sites on separate loopback hostnames
node scripts/serve_local.mjs shieldweb --port 8080 --open-as 127.0.0.1
node scripts/serve_local.mjs demo-merchant --port 8081 --open-as localhost
```

### Signing keys

Each site is signed with its own permanent key in `.signing-keys/`, which Git ignores. Back that folder up in a password manager. To create the keys the first time:

```bash
node scripts/generate_agent_facts.mjs --new-key
```

After that, run the script without `--new-key`. It signs again only when a site's files change, and stops if the key is missing or different. Use `--new-key` again only if a key is lost or leaked: visitors who trusted the old key will see a hijack warning.

On a build server, set `WARDY_SIGNING_KEY_SHIELDWEB` and `WARDY_SIGNING_KEY_DEMO_MERCHANT` to the contents of the key files.

## Official Stage 1 & Partner Verification Commands (Live HTTPS)

```bash
# Get the official challenge repository once
git clone https://github.com/cognizant-ai-labs/agentic-web ref-agentic-web

# Official partner & CORS checks (both directions)
node ref-agentic-web/skills/agentify-website/scripts/check_partner.mjs https://wardy-meridian-market.vercel.app/meridian_market --origin https://wardy-shieldweb.vercel.app
node ref-agentic-web/skills/agentify-website/scripts/check_partner.mjs https://wardy-shieldweb.vercel.app/wardy_shieldweb --origin https://wardy-meridian-market.vercel.app

# Official Stage 1 conformance checker (live HTTPS)
node ref-agentic-web/conformance/check_site.mjs https://wardy-shieldweb.vercel.app/
node ref-agentic-web/conformance/check_site.mjs https://wardy-meridian-market.vercel.app/
```

## Documentation & Verification Evidence

- [Architecture Diagrams](docs/architecture.md) — 4-agent adversarial trial flow, cross-site bridge, Ed25519 + TOFU key pinning, and Mozilla Otari tiering.
- [Standards Mapping](docs/owasp-and-itu-mapping.md) — WWAW v0.3, OWASP Agentic Top 10 (`ASI01–ASI09`), ITU-T FG-TIDA, Mozilla Otari, and Solana RFS alignment.
- [Submission Checklist & Demo Cue Sheet](docs/submission-outline.md) — outline only (write Devpost prose and record `<2:00` video in your own words/voice).
- Saved Live HTTPS Stage 1 Conformance Reports: [Wardy ShieldWeb](docs/conformance-shieldweb.txt) · [Meridian Market](docs/conformance-merchant.txt) (`PASS 2, REVIEW 0, FAIL 0`).

## License

MIT — see [LICENSE](LICENSE).
