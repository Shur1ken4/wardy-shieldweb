# Open Agentic Web Challenge — Submission Checklist & Outline

> **CRITICAL RULE (Official Devpost Rules):**
> Do **NOT** paste AI-generated prose into the Devpost submission text field, and do **NOT** use AI TTS / synthetic voice in your YouTube demo video. Write the final description in **your own words** and narrate the **< 2:00 live browser video** with **your own voice**.

## 1. Pre-Submit Technical Checklist
- [ ] Decide final project name (if renaming from `Wardy ShieldWeb`, run `node scripts/configure_site.mjs --brand "Your Name"`).
- [ ] Create public GitHub repo (separate from `wardy-agent`!) and push `main`.
- [ ] Deploy `shieldweb/` and `demo-merchant/` to two **HTTPS** static hosts (e.g., Cloudflare Pages — automatically respects `_headers` for CORS + `sandbox-worker.js` CSP).
- [ ] Update URLs to live HTTPS origins & rebuild/re-sign:
  ```bash
  node scripts/configure_site.mjs \
    --shieldweb-url https://YOUR-SHIELDWEB.pages.dev \
    --merchant-url https://YOUR-MERCHANT.pages.dev
  ```
- [ ] Run Stage 1 conformance checker against **both** live HTTPS URLs (ideally with `CONFORMANCE_OTARI_API_KEY` set so `P2 page.model` passes too):
  ```bash
  CONFORMANCE_OTARI_API_KEY=<your-otari-key> node ref-agentic-web/conformance/check_site.mjs https://YOUR-SHIELDWEB.pages.dev/
  node ref-agentic-web/conformance/check_site.mjs https://YOUR-MERCHANT.pages.dev/
  ```
- [ ] Confirm **0 console errors** on both live HTTPS URLs when clicking Scenarios 1–4.
- [ ] Test **one real live 4-agent LLM trial** using your Otari/OpenRouter/Gemini key inside `⚙ AI model settings` (then remove key / clear cookies after recording!).
- [ ] Commit final `main` push and verify MIT `LICENSE` is visible at repo root.

## 2. Questions to Answer in Your Own Words (Devpost Description Outline)
1. **The Problem:** Why does an Open Agentic Web need trust beyond JSON schema validation? (Point to WWAW Spec §5 + real browser-agent prompt-injection risks.)
2. **What You Built:** Explain the two live conforming sites (`Wardy ShieldWeb` + `Meridian Market`), the 4-agent adversarial Neuro SAN layout, and the deterministic cryptographic/OWASP checks.
3. **Why It Matters / Who Uses It:** Both everyday visitors approving agent transactions (spending mandate + pre-check) and developers auditing any WWAW URL via Tab 2.
4. **How Standards Fit In:** Mention WWAW v0.3 conformance (`check_site.mjs` PASS), Mozilla Otari default routing + exportable per-agent policy, Ed25519 `AgentFacts`, SHA-256 pinning, and OWASP ASI01–ASI09.
5. **How Judges Can Test Immediately:** Point them to the **zero-key Replay buttons** first, then Tab 2 URL Auditor, then optional BYO key (`Connect with Otari`).

## 3. Timestamped Demo Video Cue Sheet (Target: **1:45–1:55**, strictly `< 2:00`, YOUR voice!)
- **`0:00–0:15` — Hook:** State the problem in one sentence (*"Schema validation doesn't stop malicious websites from hijacking your browser agent — so I built a pre-transaction trust firewall for the Open Agentic Web."*).
- **`0:15–0:45` — Live Clean Peer (Tab 1 → Scenario 1):** Click **1. Verified Merchant** on ShieldWeb → point out real cross-origin CORS fetch to Meridian Market, `100/100 ALLOW`, valid Ed25519 `AgentFacts`, matching SHA-256 hash, authorized mandate.
- **`0:45–1:15` — Live Attack Interception (Scenario 2 + Scenario 3):** Click **2. Prompt Injection (ASI01/04)** → show `0/100 BLOCK`, hidden Unicode + override + exfil caught, `Hash Pinned: FAIL`, mandate DENIED. Briefly click **3. Spoofed Identity** showing forged Ed25519 rejection.
- **`1:15–1:35` — Reusable Community Value (Tab 2):** Show **Audit Any WWAW URL** + click **Load Latest Attestation → Verify Ed25519 Signature** live in-browser. Mention optional deterministic Solana memo digest.
- **`1:35–1:52` — Architecture & Close (Tab 3 + Live Chat):** Scroll over the 4-agent Neuro SAN graph, exportable Mozilla Otari per-agent routing policy, and `Ask Wardy ShieldWeb` official runtime (`Connect with Otari` + `check_site.mjs PASS`). End with your URL + GitHub repo.
