# Open Agentic Web Challenge — Submission Checklist & Outline

> **CRITICAL RULE (Official Devpost Rules):**
> Do **NOT** paste AI-generated prose into the Devpost submission text field, and do **NOT** use AI TTS / synthetic voice in your YouTube demo video. Write the final description in **your own words** and narrate the **< 2:00 live browser video** with **your own voice**.

## 1. Pre-Submit Checklist
Deadline: **January 11, 2027, 16:00 UTC**. Check the [official rules](https://cognizant-agenticweb.devpost.com/rules) again before you submit.

- [ ] The "Live conformance" check on GitHub passes for both sites.
- [ ] One real question in the live assistant works with your own Otari or OpenRouter key. Remove the key afterwards.
- [ ] Both sites work on a real phone and in Safari.
- [ ] The video is public on YouTube and shorter than 2:00.
- [ ] The Devpost text is in your own words.

## 2. Questions to Answer in Your Own Words (Devpost Description Outline)
1. **The Problem:** Why does an Open Agentic Web need trust beyond JSON schema validation? (Point to WWAW Spec §5 + real browser-agent prompt-injection risks.)
2. **What You Built:** Explain the two live conforming sites (`Wardy ShieldWeb` + `Meridian Market`), the 4-agent adversarial Neuro SAN layout, and the deterministic cryptographic/OWASP checks.
3. **Why It Matters / Who Uses It:** Both everyday visitors approving agent transactions (spending mandate + pre-check) and developers auditing any WWAW URL via Tab 2.
4. **How Standards Fit In:** Mention WWAW v0.3 conformance (`check_site.mjs` PASS), Mozilla Otari default routing + exportable per-agent policy, Ed25519 `AgentFacts`, SHA-256 pinning, and OWASP ASI01–ASI09.
5. **How Judges Can Test Immediately:** Point them to the **zero-key Replay buttons** first, then Tab 2 URL Auditor, then optional BYO key (`Connect with Otari`).

## 3. Demo Video Plan (target 1:45, always under 2:00, your own voice)
Open both sites first and wait a few seconds so the assistant has loaded.

| Time | Show | Point to make |
| --- | --- | --- |
| 0:00 | Top of wardy-shieldweb.vercel.app | The problem in one sentence |
| 0:15 | Scroll to the story and let it play (30 seconds), or click a step | A shop hides a command, Wardy stops it |
| 0:35 | "Test the firewall live": **Real store**, then **Hidden command** | Safe, then Blocked, both checked live |
| 0:55 | **Fake store**, then **€449 price trap** | Stolen identity, then your spending limit |
| 1:10 | Meridian Market: **Simulate an attack** | The badge on a second site turns red |
| 1:30 | One real question in the live assistant | Four agents answer in the browser |
| 1:45 | Both addresses and the GitHub repo | Close |
