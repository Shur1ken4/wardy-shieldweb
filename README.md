# Wardy ShieldWeb

**Pre-transaction trust firewall and adversarial 4-agent security auditor for the Open Agentic Web (WWAW v0.3).**

Built for the **Cognizant Open Agentic Web Challenge** using two live, independent, conforming open agentic websites over HTTPS:

1. **`shieldweb/` — Wardy ShieldWeb (`https://wardy-shieldweb.vercel.app`)**: Pre-transaction firewall, live browser-native WWAW URL auditor, delegated spending-mandate gate, signed audit ledger, zero-key interactive replay, and a **4-agent adversarial Neuro SAN network** running in the browser via the official runtime + hosted **Mozilla Otari** (`https://wardy-shieldweb.vercel.app/wardy_shieldweb.network.json`).
2. **`demo-merchant/` — Meridian Market (`https://wardy-meridian-market.vercel.app`)**: Reference hardware-security merchant storefront with a valid WWAW v0.3 base manifest (`https://wardy-meridian-market.vercel.app/meridian_market.network.json`) **plus** opt-in educational attack fixtures under `./scenarios/` (prompt injection, spoofed Ed25519 identity / drifted SHA-256 hash, and checkout mandate bait-and-switch).

## Architecture

```mermaid
flowchart LR
  User["Visitor Browser (BYO Key / Mozilla Otari)"] --> Coord["shieldweb_coordinator<br/>(Transaction Risk Judge)"]
  Coord --> Auditor["manifest_auditor<br/>(CORS + SHA-256 + Ed25519)"]
  Coord --> Pros["injection_prosecutor<br/>(OWASP ASI01/04/06/09)"]
  Coord --> Def["policy_defender<br/>(Mandate + Remediation)"]
  Coord -- "Consent Card + Bridge" --> Peer["Meridian Market<br/>(wardy-meridian-market.vercel.app)"]
  Auditor -- "CORS Fetch + WebCrypto" --> PeerFiles["agent-manifest.json<br/>.network.json<br/>/.well-known/agent-facts.json"]
  Def --> Gate["Deterministic Mandate Gate<br/>(outside the LLM)"]
  Coord --> Confirm["Browser Confirmation Dialog<br/>(record_trust_decision)"]
```

## Run Locally (Two Origins)

Requires **Node.js 22+**. No npm install required.

```bash
# 1. Build both networks & generate authentic Ed25519-signed AgentFacts
node scripts/build_all.mjs

# 2. Run unit tests (verified baseline, tamper drift, ASI01/03/04/06/07/09, Ed25519 attestation)
node --test "shieldweb/tests/*.test.mjs"

# 3. Serve both sites on separate loopback hostnames (full CORS on manifests, .well-known/* & scenarios/*)
# Terminal 1:
node scripts/serve_local.mjs shieldweb --port 8080 --open-as 127.0.0.1
# Terminal 2:
node scripts/serve_local.mjs demo-merchant --port 8081 --open-as localhost
```

Open **`http://127.0.0.1:8080/`** to use:
- **Tab 1 (Pre-Transaction Firewall & Replay):** Click any of the 4 scenarios to run a real cross-origin CORS fetch + Ed25519 check + 4-agent adversarial trial trace (works with zero API key!).
- **Tab 2 (Audit Any WWAW URL):** Paste any public HTTPS Open Agentic Web site URL (or Meridian Market fixture preset) to run an in-browser OWASP ASI01–ASI10 + SHA-256 + `AgentFacts` audit and download a signed JSON-LD Trust Attestation.
- **Tab 3 (Architecture & Otari Routing):** Inspect the 4-agent topology, exportable `otari-routing-policy.json` (per-agent virtual keys + open-weight vs. frontier escalation), and standards coverage matrix.
- **Live 4-Agent Trial Chat:** Connect a key via **Mozilla Otari** (`alibaba/qwen3.8-flash` default), OpenRouter, OpenAI, or Gemini to run the live Neuro SAN graph in-browser.

## Verification Commands

```bash
# Official partner & CORS checks (live HTTPS)
node ref-agentic-web/skills/agentify-website/scripts/check_partner.mjs https://wardy-meridian-market.vercel.app/meridian_market --origin https://wardy-shieldweb.vercel.app
node ref-agentic-web/skills/agentify-website/scripts/check_partner.mjs https://wardy-shieldweb.vercel.app/wardy_shieldweb --origin https://wardy-meridian-market.vercel.app

# Official Stage 1 conformance checker (live HTTPS)
node ref-agentic-web/conformance/check_site.mjs https://wardy-shieldweb.vercel.app/
node ref-agentic-web/conformance/check_site.mjs https://wardy-meridian-market.vercel.app/
```

## Documentation & Verification Evidence

- [Architecture Diagrams](docs/architecture.md) — 4-agent adversarial trial flow, cross-site bridge, Ed25519 + SHA-256 pinning, and Mozilla Otari tiering.
- [Standards Mapping](docs/owasp-and-itu-mapping.md) — WWAW v0.3, OWASP Agentic Top 10 (`ASI01–ASI09`), ITU-T FG-TIDA, Mozilla Otari, and Solana RFS alignment.
- [Submission Checklist & Demo Cue Sheet](docs/submission-outline.md) — outline only (write Devpost prose and record `<2:00` video in your own words/voice).
- Saved Stage 1 Conformance Reports: [Wardy ShieldWeb](docs/conformance-shieldweb.txt) · [Meridian Market](docs/conformance-merchant.txt) (`Result: PASS` on both).

## License

MIT — see [LICENSE](LICENSE).
