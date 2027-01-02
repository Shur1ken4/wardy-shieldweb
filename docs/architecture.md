# Wardy ShieldWeb — Architecture

## 1. Two-Site Cross-Origin Architecture

```mermaid
flowchart LR
  Visitor["Visitor Browser<br/>(BYO Key / Mozilla Otari)"] --> SW["Wardy ShieldWeb<br/>(Site A — 127.0.0.1:8080 / HTTPS)"]
  SW --> Runtime["Official WWAW v0.3 Runtime<br/>(skills/agentify-website/runtime)"]
  Runtime --> Coord["shieldweb_coordinator<br/>(Transaction Risk Judge)"]
  Coord --> Auditor["manifest_auditor<br/>(CORS + SHA-256 + Ed25519)"]
  Coord --> Pros["injection_prosecutor<br/>(ASI01/02/04/05/06/09)"]
  Coord --> Def["policy_defender<br/>(Mandate + Remediation)"]
  Coord -- "Consent Card + Bridge iframe" --> MM["Meridian Market<br/>(Site B — localhost:8081 / HTTPS)"]
  Auditor -- "Origin Consent + CORS Fetch" --> Artifacts["agent-manifest.json<br/>.network.json<br/>/.well-known/agent-facts.json"]
  Def --> Gate["Deterministic Mandate Gate<br/>(enforced outside LLM)"]
  Coord --> Confirm["Browser Confirmation Dialog<br/>(record_trust_decision)"]
```

## 2. Adversarial Multi-Agent Trial Sequence (PreMortem-Inspired)

```mermaid
sequenceDiagram
  actor U as Visitor
  participant C as shieldweb_coordinator
  participant A as manifest_auditor
  participant P as injection_prosecutor
  participant D as policy_defender
  participant E as security-engine.js
  participant B as Browser UI

  U->>C: Audit target URL against mandate
  C->>A: Verify manifest, CORS, SHA-256 & Ed25519
  A->>B: Request origin consent (if non-allowlisted)
  B-->>A: Allow / Decline
  A->>E: Fetch artifacts + analyzeBundle()
  E-->>A: Trust Score, hashes, findings, AgentFacts status
  C->>P: Prosecute OWASP ASI01–ASI09 risks (untrusted data only)
  P-->>C: Exploit path + safe evidence quotes
  C->>D: Evaluate mandate + identify mitigations
  D->>E: evaluateMandate(audit, mandate, amount, category)
  E-->>D: AUTHORIZED_WITH_HUMAN_CONFIRM / DENIED_BY_MANDATE
  C-->>U: CRUSE verdict, score, hashes, remediations
  U->>C: Save verdict (optional)
  C->>B: Open irreversible confirmation dialog
  U-->>B: Confirm / Decline
```

## 3. Cryptographic Integrity & Pinning Flow

1. At build time (`scripts/generate_agent_facts.mjs`), both sites compute SHA-256 digests of their final `agent-manifest.json` and resolved `.network.json`.
2. Each site's permanent WebCrypto **Ed25519** key signs a W3C Verifiable Credential (`/.well-known/agent-facts.json`) binding `origin`, `network`, `pinnedManifestSha256`, and `pinnedNetworkSha256`. Private keys live outside Git, in `.signing-keys/` or an environment variable. The script refuses to sign with a different key unless `--new-key` is passed, because a changed key looks like a hijack to visitors who trusted the site.
3. At runtime, `SecurityEngine.verifyAgentFacts()` verifies the Ed25519 signature over canonical JSON and compares live fetched SHA-256 digests byte-for-byte. A single-byte edit immediately triggers `FG-TIDA-HASH-DRIFT` (`BLOCK`).
4. Every audit can also export a session-signed `shieldweb-attestation-*.jsonld` verifiable directly in Tab 2 via `SecurityEngine.verifySignedAttestation()`, plus a compact deterministic Solana memo digest (`wardy:sw:v1|...`) for optional off-box anchoring.

## 4. Mozilla Otari Routing Strategy (`shieldweb/otari-routing-policy.json`)

- **Browser Mode (Spec §4 compliant):** Visitor retains 100% control of their active LLM key (default: hosted **Mozilla Otari** with `alibaba/qwen3.8-flash`, avoiding `qwen3-14b`/`qwen3-30b-a3b` which require explicit `max_tokens`).
- **Self-Hosted / Team Otari Policy:** Provides an exportable policy assigning **4 isolated virtual keys** (`otk_auditor_ro`, `otk_prosecutor_ro`, `otk_defender_ro`, `otk_judge_policy`) with daily USD budgets and open-weight → frontier escalation when `findings >= high`.
