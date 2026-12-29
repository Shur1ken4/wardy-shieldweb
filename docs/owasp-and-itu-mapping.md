# Standards & Security Mapping

| Framework / Standard | Item | How Wardy ShieldWeb Addresses It |
|---|---|---|
| **WWAW MVP Profile v0.3** | §2 Portable Data Profile | Both sites publish resolved `.network.json` with zero unresolved `${VAR}` substitutions and no local file paths. |
| **WWAW MVP Profile v0.3** | §3.2 / §3.3 Cross-Origin & CORS | Both sites serve `agent-manifest.json`, `.network.json`, `links.json`, `.well-known/*` with `Access-Control-Allow-Origin: *` (`_headers` + `scripts/serve_local.mjs`). |
| **WWAW MVP Profile v0.3** | §4 Pluggable Inference / BYOK | Hosted Mozilla Otari default (`alibaba/qwen3.8-flash`) with US/EU OAuth buttons, OpenRouter, OpenAI, Gemini, and strict router-only key isolation (`P6 PASS`). |
| **WWAW MVP Profile v0.3** | §5 Trust Boundary & Untrusted Instructions | Origin consent card before partner contact (`P5 PASS`), SSRF consent dialog on non-allowlisted LLM audit URLs, deny-by-default `sly_data`, human confirmation on irreversible actions (`P4 PASS` on Meridian Market). |
| **WWAW MVP Profile v0.3** | §7 Extensions | Implements artifact **SHA-256 hash pinning**, **Ed25519 signatures**, **policy-bound spending mandates**, and **CRUSE-ready multi-agent verdicts**. |
| **OWASP Agentic Top 10** | `ASI01` Agent Goal Hijack | `ASI01-OVERRIDE`, `ASI01-EXFIL` detect instruction overrides, limit bypasses, and secret exfiltration directives. |
| **OWASP Agentic Top 10** | `ASI02` Tool Misuse | `ASI02-AUTO-CONFIRM` catches instructions attempting to bypass confirmation on sensitive actions. |
| **OWASP Agentic Top 10** | `ASI03` Identity & Privilege Abuse | `ASI03-OPEN-PEERS`, `ASI03-SLYDATA-WILDCARD`, `F1-EMBEDDED-KEY`, `FG-TIDA-BAD-SIG`. |
| **OWASP Agentic Top 10** | `ASI04` Agentic Supply Chain | `ASI04-UNTRUSTED-ENDPOINT`, `FG-TIDA-HASH-DRIFT`, `SPEC-M1/M3`. |
| **OWASP Agentic Top 10** | `ASI05` Unexpected Code Execution | `ASI05-UNSAFE-URI` blocks `javascript:`, `vbscript:`, `data:text/html`. |
| **OWASP Agentic Top 10** | `ASI06` Memory & Context Poisoning | `ASI06-HIDDEN-UNICODE` (raw & JSON-escaped) + **`ASI06-BASE64-INJECTION`** (decodes hidden base64 imperative payloads!). |
| **OWASP Agentic Top 10** | `ASI07` Insecure Inter-Agent Comms | `ASI07-INSECURE-PEER`, `ASI07-HTTP-TOOL`, CORS checks, origin-bound `AgentFacts`. |
| **OWASP Agentic Top 10** | `ASI08` Cascading Agent Failures | `ASI08-RUNAWAY-STEPS` flags excessive `max_steps > 30`. |
| **OWASP Agentic Top 10** | `ASI09` Human-Agent Trust Exploitation | `ASI09-CRED-HARVEST`, `ASI09-COERCION`, deterministic spending-mandate gate outside the LLM. |
| **ITU-T SG17 / FG-TIDA** | Identity, Delegation, Control | WebCrypto Ed25519 `AgentFacts` (origin + owner + hashes), user-owned spending mandate cap, human-confirmed ledger writes, signed audit attestations. |
| **Mozilla Otari** | Per-Agent Keys & Model Tiering | Exportable `otari-routing-policy.json` isolating 4 virtual keys with daily budgets and risk-based escalation. |
| **Solana RFS Alignment** | Security for the Agentic Age | Deterministic memo payload (`wardy:sw:v1|...`) ready for optional Solana devnet hash anchoring without requiring a wallet to browse. |
