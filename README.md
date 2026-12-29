# Wardy ShieldWeb (v2.0)

**Pre-transaction trust firewall, TOFU key-pinning verifier, outbound egress guard, and adversarial 4-agent security auditor for the Open Agentic Web (WWAW MVP Profile v0.3).**

Built for the **Cognizant Open Agentic Web Challenge** using two live, independent, cross-origin conforming agentic websites over HTTPS:

1. **`shieldweb/` — Wardy ShieldWeb (`https://wardy-shieldweb.vercel.app`)**:
   - Browser-native pre-transaction firewall, live WWAW URL auditor, and **4-agent adversarial Neuro SAN network** (`shieldweb_coordinator`, `manifest_auditor`, `injection_prosecutor`, `policy_defender`) running on the unmodified official WWAW runtime + hosted **Mozilla Otari** (`https://wardy-shieldweb.vercel.app/wardy_shieldweb.network.json`).
   - **WebCrypto Cryptography:** Ed25519 `AgentFacts` verification, **RFC 7638 JWK SHA-256 TOFU Public-Key Pinning** (catches hijacked peers even if an attacker generates a new Ed25519 keypair and validly re-signs), SHA-256 artifact hash pinning, non-extractable (`extractable: false`) session Ed25519 signing keys, and an **Ed25519-signed, SHA-256 hash-chained Verdict Ledger** sealing raw signature receipts into WWAW private `sly_data` (with 1-click **1-Byte Tamper Test**).
   - **Private Buyer Vault & Outbound Egress Firewall (Spec §4 & §5):** Isolates private buyer reserve ceilings and honeyword canary secrets outside LLM tool state (`get_shield_state` never exposes them) and inspects every cross-origin peer request before opening a Consent Card (`<140`-char truncation limit, zero API keys, zero PII, zero Unicode Tags, zero Private Vault leaks).
   - **11-Rule Deterministic Scanner (`OWASP ASI01–ASI09` + WWAW Spec §4/§5/§7):** Catches direct & indirect prompt overrides, zero-click Markdown image query exfiltration, Plane-14 Unicode Tag (`U+E0000–U+E007F`) ASCII smuggling, BiDi Trojan Source (`\u202E`), Base64 & URL-percent-encoded payloads, `javascript:`/`data:text/html` URIs, `__proto__` prototype pollution, `publisher_funded == byok_router` BYOK key-leak traps, wildcard `sly_data`, open peer policies, and fail-closed spending mandate violations (`NaN`/negative/cap-breach).
   - **Callable Public Peer Oracle (`bridge/bridge-actions.js`):** Shares three stateless read-only actions (`get_shield_state`, `get_owasp_rules`, `inspect_artifact_text`, `callerOrigins: ["*"]`) with every site on the Open Agentic Web.
   - **Reusable Ecosystem Kit:** Zero-dependency 1-line Shadow DOM Web Component (`<shieldweb-badge>`, `/embed/shieldweb-badge.js`) + standalone Node 22+ CI/CD security gate (`scripts/audit_cli.mjs`).
2. **`demo-merchant/` — Meridian Market (`https://wardy-meridian-market.vercel.app`)**:
   - Independent hardware-security merchant storefront (`https://wardy-meridian-market.vercel.app/meridian_market.network.json`) embedding `<shieldweb-badge>` live in its header, calling Wardy ShieldWeb across origins after consent, gating demo orders behind native browser confirmation (`effect: "irreversible"`), and serving opt-in educational attack fixtures under `./scenarios/` (prompt injection, spoofed Ed25519 identity / drifted SHA-256 hash, and checkout mandate bait-and-switch).

## Architecture

```mermaid
flowchart LR
  User["Visitor Browser (BYO Key / Mozilla Otari)"] --> Vault["Private Buyer Vault +<br/>140-Char Egress Firewall"]
  User --> Coord["shieldweb_coordinator<br/>(Transaction Risk Judge)"]
  Coord --> Auditor["manifest_auditor<br/>(CORS + SHA-256 + Ed25519 + TOFU Key Pin)"]
  Coord --> Pros["injection_prosecutor<br/>(OWASP ASI01–09 + Unicode Tags + Base64)"]
  Coord --> Def["policy_defender<br/>(Fail-Closed Mandate + Remediations)"]
  Coord -- "Egress Guard + Consent Card" --> Peer["Meridian Market<br/>(wardy-meridian-market.vercel.app)"]
  Auditor -- "8s / 512KB / SSRF-Guarded CORS" --> PeerFiles["agent-manifest.json<br/>.network.json<br/>/.well-known/agent-facts.json"]
  Coord --> Confirm["Browser Confirmation Dialog<br/>(Hash-Chained Ed25519 Ledger + sly_data)"]
```

## Reusable 1-Line Web Component & CI CLI

```html
<!-- Embed live Ed25519 + SHA-256 + OWASP verification on any Open Agentic Website -->
<script type="module" src="https://wardy-shieldweb.vercel.app/embed/shieldweb-badge.js"></script>
<shieldweb-badge src="https://wardy-meridian-market.vercel.app"></shieldweb-badge>
```

```bash
# Zero-dependency Node 22+ CLI / GitHub Actions security gate
node scripts/audit_cli.mjs https://wardy-meridian-market.vercel.app --max-amount 100 --fail-on-review
node scripts/audit_cli.mjs https://wardy-shieldweb.vercel.app --max-amount 100 --fail-on-review
```

## Run & Test Locally (Node.js 22+, Zero Dependencies)

```bash
# 1. Build both networks & sign Ed25519 AgentFacts with non-extractable keys
node scripts/build_all.mjs

# 2. Run 19 unit + adversarial red-team tests
node --test "shieldweb/tests/*.test.mjs"

# 3. Serve both sites on separate loopback hostnames
node scripts/serve_local.mjs shieldweb --port 8080 --open-as 127.0.0.1
node scripts/serve_local.mjs demo-merchant --port 8081 --open-as localhost
```

## Official Stage 1 & Partner Verification Commands (Live HTTPS)

```bash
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
- Saved Live HTTPS Stage 1 Conformance Reports: [Wardy ShieldWeb](docs/conformance-shieldweb.txt) · [Meridian Market](docs/conformance-merchant.txt) (`Result: PASS` on all checks).

## License

MIT — see [LICENSE](LICENSE).
