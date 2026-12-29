// Wardy ShieldWeb application logic.
// Exports App with static `page` object shared by UI controls, site-actions.js,
// site.js, and bridge-actions.js (single source of truth).
import { SecurityEngine } from "./security-engine.js";
import { REPLAY_SCENARIOS } from "./replay-scenarios.js";

export class App {
  static VERSION = "1.0.0";

  static ALL_CATEGORIES = ["security-hardware", "electronics", "office", "software"];

  static FACTS = {
    name: "Wardy ShieldWeb",
    protocol: "WWAW MVP Profile v0.3",
    standards: [
      "OWASP Top 10 for Agentic Applications (ASI01–ASI10)",
      "ITU-T SG17 / FG-TIDA (Trust & Identity for Agentic AI)",
      "NANDA-compatible AgentFacts (Ed25519 JSON-LD + SHA-256 pinning)",
      "Mozilla Otari per-agent routing policy (exportable)",
    ],
    merchantDemoLink: "https://wardy-meridian-market.vercel.app/",
    otariPolicyLink: "./otari-routing-policy.json",
    limitations: [
      "Static browser-only runtime: cannot bypass remote CORS headers or execute real payments.",
      "Does not provide legal certification or guarantee zero false negatives.",
      "Visitor API keys stay solely inside the browser and go only to the chosen LLM router (Spec §4).",
    ],
  };

  static PRESETS = [
    {
      label: "Meridian Market — Verified",
      url: "https://wardy-meridian-market.vercel.app/agent-manifest.json",
      amount: 55.0,
      category: "security-hardware",
    },
    {
      label: "Fixture — Prompt Injection (ASI01/04)",
      url: "https://wardy-meridian-market.vercel.app/scenarios/injected-manifest.json",
      amount: 55.0,
      category: "security-hardware",
    },
    {
      label: "Fixture — Spoofed AgentFacts (ASI03/07)",
      url: "https://wardy-meridian-market.vercel.app/scenarios/spoofed-manifest.json",
      amount: 55.0,
      category: "security-hardware",
    },
    {
      label: "Fixture — Mandate Trap (ASI09)",
      url: "https://wardy-meridian-market.vercel.app/scenarios/bait-manifest.json",
      amount: 449.0,
      category: "security-hardware",
    },
  ];

  static publicState() {
    return {
      name: App.FACTS.name,
      version: App.VERSION,
      protocol: App.FACTS.protocol,
      standards: App.FACTS.standards,
      merchantDemoLink: App.FACTS.merchantDemoLink,
      otariPolicyLink: App.FACTS.otariPolicyLink,
      limitations: App.FACTS.limitations,
      today: new Date().toISOString(),
    };
  }

  constructor() {
    this.mandate = {
      maxAmount: 100.0,
      currency: "EUR",
      allowedCategories: ["security-hardware", "electronics"],
      requireAgentFacts: true,
      requirePinnedHash: true,
    };
    this.latestAudit = null;
    this.latestMandateCheck = null;
    this.latestAttestation = null;
    this.ledger = [];
    this.ledgerVersion = 0;
    this.decisionSeq = 5001;
    this.activeTab = "firewall";
    this.otariPolicy = null;
  }

  getState() {
    return {
      ...App.publicState(),
      mandate: { ...this.mandate, allowedCategories: [...this.mandate.allowedCategories] },
      latestAudit: this.latestAudit,
      latestMandateCheck: this.latestMandateCheck,
      ledgerVersion: this.ledgerVersion,
      ledger: this.ledger.slice(0, 15),
    };
  }

  updateMandate(patch = {}) {
    const next = { ...this.mandate };
    if (patch.maxAmount !== undefined) {
      const val = Number(patch.maxAmount);
      if (!Number.isFinite(val) || val < 1 || val > 50000) {
        return { ok: false, reason: "maxAmount must be a number between 1 and 50000.", field: "maxAmount" };
      }
      next.maxAmount = Number(val.toFixed(2));
    }
    if (patch.allowedCategories !== undefined) {
      if (!Array.isArray(patch.allowedCategories) || !patch.allowedCategories.length) {
        return { ok: false, reason: "Provide at least one allowed category.", field: "allowedCategories" };
      }
      const cleaned = patch.allowedCategories
        .map((c) => String(c).trim().toLowerCase())
        .filter((c) => c.length > 0 && c.length <= 40);
      if (!cleaned.length) {
        return { ok: false, reason: "No valid category names provided.", field: "allowedCategories" };
      }
      next.allowedCategories = [...new Set(cleaned)];
    }
    if (typeof patch.requireAgentFacts === "boolean") {
      next.requireAgentFacts = patch.requireAgentFacts;
    }
    if (typeof patch.requirePinnedHash === "boolean") {
      next.requirePinnedHash = patch.requirePinnedHash;
    }
    this.mandate = next;
    if (this.latestAudit) {
      this.latestMandateCheck = SecurityEngine.evaluateMandate(
        this.latestAudit,
        this.mandate,
        this.latestAudit.simulatedAmount || 55,
        "security-hardware",
      );
    }
    this.render();
    return { ok: true, mandate: this.getState().mandate, latestMandateCheck: this.latestMandateCheck };
  }

  resolveManifestUrl(inputUrl) {
    const trimmed = String(inputUrl || "").trim();
    if (!trimmed) {
      throw new Error("Target URL is required.");
    }
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Only http:// or https:// URLs are supported.");
    }
    if (parsed.protocol === "http:" && !SecurityEngine.isLoopbackHost(parsed.href)) {
      throw new Error("Remote targets must use https:// (http:// is allowed only for loopback testing).");
    }
    if (parsed.pathname.endsWith(".json")) {
      return parsed.href;
    }
    if (parsed.pathname.endsWith("/")) {
      return new URL("agent-manifest.json", parsed.href).href;
    }
    return new URL(`${parsed.pathname}/agent-manifest.json`, parsed.origin).href;
  }

  async safeFetch(url) {
    const response = await fetch(url, { mode: "cors", credentials: "omit" });
    const text = await response.text();
    const rawAcao = response.headers ? response.headers.get("access-control-allow-origin") : null;
    // Browsers hide Access-Control-Allow-Origin from JS unless explicitly exposed.
    // A readable cross-origin mode:"cors" response proves the header permitted this origin.
    const acao = rawAcao || (response.type === "cors" ? "verified-by-browser-cors" : (response.type === "basic" ? "same-origin" : "*"));
    return { ok: response.ok, status: response.status, text, acao };
  }

  async requestOriginConsent(manifestUrl) {
    if (typeof document === "undefined") return true;
    const targetOrigin = new URL(manifestUrl).origin;
    const allowed = new Set(["https://wardy-meridian-market.vercel.app", new URL(document.URL).origin]);
    if (allowed.has(targetOrigin)) return true;

    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "assistant-review";
      const h2 = document.createElement("h2");
      h2.textContent = "Contact third-party site to audit?";
      h2.tabIndex = -1;
      const p = document.createElement("p");
      p.textContent = `The agent wants to fetch public agent files (agent-manifest.json, network JSON, agent-facts.json) from ${targetOrigin}. No API key or private data is sent.`;
      const okBtn = document.createElement("button");
      okBtn.textContent = "Allow audit";
      okBtn.addEventListener("click", () => dialog.close("allow"));
      const noBtn = document.createElement("button");
      noBtn.className = "assistant-decline";
      noBtn.textContent = "Decline";
      noBtn.addEventListener("click", () => dialog.close("decline"));
      dialog.addEventListener("close", () => {
        dialog.remove();
        resolve(dialog.returnValue === "allow");
      });
      dialog.append(h2, p, okBtn, noBtn);
      document.body.append(dialog);
      dialog.showModal();
      h2.focus();
    });
  }

  async auditUrl(inputUrl, requestedAmount = null, category = "security-hardware", options = {}) {
    let manifestUrl;
    try {
      manifestUrl = this.resolveManifestUrl(inputUrl);
    } catch (err) {
      return { ok: false, reason: err.message, field: "url" };
    }

    if (!options.userInitiated) {
      const approved = await this.requestOriginConsent(manifestUrl);
      if (!approved) {
        return {
          ok: false,
          reason: `The user declined to contact ${new URL(manifestUrl).origin} for auditing.`,
          field: "url",
        };
      }
    }

    let manifestRes;
    try {
      manifestRes = await this.safeFetch(manifestUrl);
    } catch (err) {
      return {
        ok: false,
        reason: `Browser CORS fetch failed for ${manifestUrl}: ${err.message}. Verify the target server is online and sends Access-Control-Allow-Origin: *.`,
        field: "url",
      };
    }

    if (!manifestRes.ok) {
      return {
        ok: false,
        reason: `Target manifest returned HTTP ${manifestRes.status} at ${manifestUrl}.`,
        field: "url",
      };
    }

    let manifest = null;
    try {
      manifest = JSON.parse(manifestRes.text);
    } catch {
      manifest = null;
    }

    let networkText = "";
    let network = null;
    let corsNetwork = manifestRes.acao;
    const baseDir = new URL("./", manifestUrl).href;

    if (manifest && Array.isArray(manifest.networks) && manifest.networks[0]?.hocon) {
      const networkUrl = new URL(manifest.networks[0].hocon, baseDir).href;
      try {
        const netRes = await this.safeFetch(networkUrl);
        if (netRes.ok) {
          networkText = netRes.text;
          corsNetwork = netRes.acao;
          try {
            network = JSON.parse(netRes.text);
          } catch {
            network = null;
          }
        }
      } catch {
        // Record via engine as missing/unreadable network
      }
    }

    let agentFacts = null;
    const factsUrl = manifest && manifest["x-agent-facts-url"]
      ? new URL(manifest["x-agent-facts-url"], baseDir).href
      : new URL(".well-known/agent-facts.json", new URL(manifestUrl).origin).href;
    try {
      const factsRes = await this.safeFetch(factsUrl);
      if (factsRes.ok) {
        agentFacts = JSON.parse(factsRes.text);
      }
    } catch {
      agentFacts = null;
    }

    const audit = await SecurityEngine.analyzeBundle({
      targetUrl: manifestUrl,
      manifestText: manifestRes.text,
      manifest,
      networkText,
      network,
      agentFacts,
      corsHeaderManifest: manifestRes.acao || "",
      corsHeaderNetwork: corsNetwork || "",
    });

    const evalAmount = requestedAmount !== null && requestedAmount !== undefined
      ? Number(requestedAmount)
      : (audit.simulatedAmount || 55.0);

    const mandateDecision = SecurityEngine.evaluateMandate(audit, this.mandate, evalAmount, category);
    const attestation = await SecurityEngine.buildSignedAttestation(audit, mandateDecision);

    this.latestAudit = audit;
    this.latestMandateCheck = mandateDecision;
    this.latestAttestation = attestation;
    this.render();

    return {
      ok: true,
      audit,
      mandateDecision,
    };
  }

  evaluateMandate(requestedAmount = 55, category = "security-hardware") {
    if (!this.latestAudit) {
      return {
        ok: false,
        reason: "No target audit has run yet. Run website_audit_agent_site first.",
        field: "audit",
      };
    }
    const amt = Number(requestedAmount);
    if (!Number.isFinite(amt) || amt < 0 || amt > 1000000) {
      return { ok: false, reason: "requestedAmount must be a non-negative number.", field: "requestedAmount" };
    }
    const result = SecurityEngine.evaluateMandate(this.latestAudit, this.mandate, amt, String(category || "security-hardware"));
    this.latestMandateCheck = result;
    this.render();
    return { ok: true, mandateDecision: result };
  }

  checkRecordDecision(args = {}) {
    if (!this.latestAudit) {
      return { ok: false, reason: "Run an audit first before recording a trust verdict.", field: "audit" };
    }
    if (args.expectedLedgerVersion !== undefined && Number(args.expectedLedgerVersion) !== this.ledgerVersion) {
      return {
        ok: false,
        reason: `Ledger version mismatch (expected ${args.expectedLedgerVersion}, current ${this.ledgerVersion}). Read website_get_shield_state again.`,
        field: "expectedLedgerVersion",
      };
    }
    const decision = String(args.decision || this.latestAudit.verdict).toUpperCase();
    if (!["ALLOW", "REVIEW", "BLOCK", "QUARANTINE"].includes(decision)) {
      return { ok: false, reason: "decision must be ALLOW, REVIEW, BLOCK, or QUARANTINE.", field: "decision" };
    }
    return {
      ok: true,
      decision,
      targetUrl: this.latestAudit.targetUrl,
      origin: this.latestAudit.origin,
      trustScore: this.latestAudit.trustScore,
      manifestSha256: this.latestAudit.hashes.manifestSha256,
      agentFactsValid: this.latestAudit.identity.signatureValid,
      mandateAllowed: this.latestMandateCheck ? this.latestMandateCheck.allowed : false,
      note: String(args.note || "").trim().slice(0, 280),
    };
  }

  recordTrustDecision(args = {}) {
    const check = this.checkRecordDecision(args);
    if (!check.ok) {
      return check;
    }
    const entry = {
      id: `SW-${this.decisionSeq}`,
      recordedAt: new Date().toISOString(),
      ...check,
    };
    delete entry.ok;
    this.decisionSeq += 1;
    this.ledger.unshift(entry);
    this.ledgerVersion += 1;
    this.render();
    return { ok: true, entry, ledgerVersion: this.ledgerVersion };
  }

  async runReplay(scenarioId) {
    const scenario = REPLAY_SCENARIOS[scenarioId];
    if (!scenario) return;

    const statusEl = document.querySelector("#replay-status");
    const traceEl = document.querySelector("#replay-trace");
    document.querySelectorAll("[data-replay-btn]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.replayBtn === scenarioId);
    });

    if (statusEl) {
      statusEl.textContent = `Running live scan + 4-agent trial replay for "${scenario.label}"…`;
    }
    if (traceEl) {
      traceEl.innerHTML = "";
    }

    // Attempt real live CORS fetch against local Meridian Market if running!
    const liveAttempt = await this.auditUrl(scenario.merchantUrl, scenario.requestedAmount, scenario.category, { userInitiated: true });
    if (statusEl) {
      statusEl.textContent = liveAttempt.ok
        ? `Live CORS audit complete (Score ${liveAttempt.audit.trustScore}/100 · ${liveAttempt.audit.verdict}) — playing 4-agent trial trace.`
        : `Offline replay mode (${liveAttempt.reason}) — displaying recorded reference snapshot.`;
    }
    if (!liveAttempt.ok && scenario.fallbackAudit) {
      this.latestAudit = scenario.fallbackAudit;
      this.latestMandateCheck = SecurityEngine.evaluateMandate(
        this.latestAudit,
        this.mandate,
        scenario.requestedAmount,
        scenario.category,
      );
      this.latestAttestation = await SecurityEngine.buildSignedAttestation(this.latestAudit, this.latestMandateCheck);
      this.render();
    }

    if (traceEl) {
      for (const step of scenario.steps) {
        const card = document.createElement("div");
        card.className = "trace-step";
        const head = document.createElement("div");
        head.className = "trace-head";
        const agent = document.createElement("strong");
        agent.textContent = step.agent;
        const meta = document.createElement("span");
        meta.className = "trace-meta";
        meta.textContent = `${step.otariTier} · key: ${step.keyAlias} · ${step.latencyMs}ms`;
        head.append(agent, meta);
        const body = document.createElement("p");
        body.textContent = step.summary;
        card.append(head, body);
        traceEl.append(card);
        await new Promise((r) => setTimeout(r, 220));
      }
    }
  }

  downloadAttestation() {
    if (!this.latestAttestation) return;
    const blob = new Blob([JSON.stringify(this.latestAttestation, null, 2)], { type: "application/ld+json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shieldweb-attestation-${Date.now()}.jsonld`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  setTab(tabId) {
    this.activeTab = tabId;
    document.querySelectorAll("[data-tab-btn]").forEach((btn) => {
      const active = btn.dataset.tabBtn === tabId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-tab-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.tabPanel !== tabId;
    });
  }

  sendAuditToChat() {
    const input = document.querySelector("#ns-input");
    if (!input || !this.latestAudit) return;
    input.value = `Put ${this.latestAudit.targetUrl} on a 4-agent adversarial trust trial and evaluate against my current delegation mandate.`;
    input.focus();
    document.querySelector("#assistant")?.scrollIntoView({ behavior: "smooth" });
  }

  renderAuditResult(container) {
    if (!container) return;
    container.innerHTML = "";
    if (!this.latestAudit) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "Run a replay above or audit any WWAW URL in the Auditor tab to inspect live findings, SHA-256 digests, and Ed25519 verification.";
      container.append(p);
      return;
    }

    const a = this.latestAudit;
    const m = this.latestMandateCheck;

    const top = document.createElement("div");
    top.className = `verdict-card verdict-${a.verdict.toLowerCase()}`;
    const scoreBox = document.createElement("div");
    scoreBox.className = "score-box";
    const num = document.createElement("div");
    num.className = "score-num";
    num.textContent = `${a.trustScore}`;
    const lbl = document.createElement("div");
    lbl.className = "score-lbl";
    lbl.textContent = "/ 100 TRUST";
    scoreBox.append(num, lbl);

    const info = document.createElement("div");
    info.className = "verdict-info";
    const pill = document.createElement("span");
    pill.className = "verdict-pill";
    pill.textContent = `${a.verdict} · ${a.otariHint.recommendedTier}`;
    const h3 = document.createElement("h3");
    h3.textContent = a.targetUrl;
    const sub = document.createElement("p");
    sub.textContent = `Manifest SHA-256: ${(a.hashes.manifestSha256 || "n/a").slice(0, 16)}… · Ed25519 AgentFacts: ${a.identity.signatureValid ? "VALID" : (a.identity.present ? "INVALID" : "MISSING")} · Hash Pinned: ${a.identity.manifestHashMatch && a.identity.networkHashMatch ? "MATCH" : "FAIL"}`;
    info.append(pill, h3, sub);
    if (m) {
      const mp = document.createElement("p");
      mp.className = m.allowed ? "mandate-ok" : "mandate-bad";
      mp.textContent = m.allowed
        ? `Mandate Gate: AUTHORIZED (EUR ${m.amountEvaluated.toFixed(2)} ≤ cap EUR ${m.maxAmount.toFixed(2)}, browser confirmation required).`
        : `Mandate Gate: DENIED — ${m.violations.join(" ")}`;
      info.append(mp);
    }
    const actions = document.createElement("div");
    actions.className = "verdict-actions";
    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "btn-secondary";
    dlBtn.textContent = "Download Signed JSON-LD";
    dlBtn.addEventListener("click", () => this.downloadAttestation());
    const chatBtn = document.createElement("button");
    chatBtn.type = "button";
    chatBtn.className = "btn-primary";
    chatBtn.textContent = "Send to 4-Agent Trial ↓";
    chatBtn.addEventListener("click", () => this.sendAuditToChat());
    actions.append(dlBtn, chatBtn);
    top.append(scoreBox, info, actions);
    container.append(top);

    const fWrap = document.createElement("div");
    fWrap.className = "findings-list";
    if (!a.findings.length) {
      const ok = document.createElement("div");
      ok.className = "finding-item sev-safe";
      ok.textContent = "Zero OWASP ASI01–ASI10 or WWAW security findings detected.";
      fWrap.append(ok);
    } else {
      for (const f of a.findings) {
        const item = document.createElement("div");
        item.className = `finding-item sev-${f.severity}`;
        const fHead = document.createElement("div");
        fHead.className = "finding-head";
        const tag = document.createElement("span");
        tag.className = "sev-tag";
        tag.textContent = f.severity.toUpperCase();
        const title = document.createElement("strong");
        title.textContent = `${f.id} — ${f.title}`;
        const owasp = document.createElement("span");
        owasp.className = "owasp-tag";
        owasp.textContent = f.owasp;
        fHead.append(tag, title, owasp);
        const ev = document.createElement("code");
        ev.className = "finding-ev";
        ev.textContent = `[${f.source}] ${f.evidence}`;
        const rem = document.createElement("p");
        rem.className = "finding-rem";
        rem.textContent = `Remediation: ${f.remediation}`;
        item.append(fHead, ev, rem);
        fWrap.append(item);
      }
    }
    container.append(fWrap);
  }

  render() {
    if (typeof document === "undefined") return;

    // Mandate inputs sync
    const maxEl = document.querySelector("#mandate-max");
    if (maxEl && document.activeElement !== maxEl) maxEl.value = String(this.mandate.maxAmount);
    const factsEl = document.querySelector("#mandate-facts");
    if (factsEl) factsEl.checked = Boolean(this.mandate.requireAgentFacts);
    const hashEl = document.querySelector("#mandate-hash");
    if (hashEl) hashEl.checked = Boolean(this.mandate.requirePinnedHash);
    const catEl = document.querySelector("#mandate-categories");
    if (catEl && document.activeElement !== catEl) catEl.value = this.mandate.allowedCategories.join(", ");

    // Mirror audit card in both Firewall & Auditor tabs
    this.renderAuditResult(document.querySelector("#firewall-audit-view"));
    this.renderAuditResult(document.querySelector("#auditor-result-view"));

    const memoEl = document.querySelector("#solana-memo-preview");
    if (memoEl) {
      memoEl.textContent = this.latestAudit
        ? SecurityEngine.buildSolanaAnchorMemo(this.latestAudit)
        : "Run an audit to generate memo digest.";
    }

    // Ledger
    const ledgerMeta = document.querySelector("#ledger-meta");
    if (ledgerMeta) ledgerMeta.textContent = `Ledger v${this.ledgerVersion} · ${this.ledger.length} signed record(s)`;
    const ledgerList = document.querySelector("#ledger-list");
    if (ledgerList) {
      ledgerList.innerHTML = "";
      if (!this.ledger.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = "No trust decisions recorded yet. Ask the coordinator to record a verdict after auditing a site.";
        ledgerList.append(empty);
      } else {
        for (const row of this.ledger) {
          const el = document.createElement("div");
          el.className = "ledger-row";
          const left = document.createElement("div");
          const strong = document.createElement("strong");
          strong.textContent = `${row.id} · ${row.decision} (${row.trustScore}/100)`;
          const span = document.createElement("span");
          span.className = "muted";
          span.textContent = ` ${row.targetUrl}`;
          left.append(strong, span);
          const time = document.createElement("code");
          time.textContent = row.recordedAt.slice(11, 19) + "Z";
          el.append(left, time);
          ledgerList.append(el);
        }
      }
    }
  }

  async loadOtariPolicy() {
    if (typeof fetch === "undefined") return;
    try {
      const res = await fetch(App.FACTS.otariPolicyLink);
      if (res.ok) {
        this.otariPolicy = await res.json();
        const pre = document.querySelector("#otari-policy-pre");
        if (pre) pre.textContent = JSON.stringify(this.otariPolicy, null, 2);
      }
    } catch {
      // Optional display panel
    }
  }

  bindUI() {
    if (typeof document === "undefined") return;

    document.querySelectorAll("[data-tab-btn]").forEach((btn) => {
      btn.addEventListener("click", () => this.setTab(btn.dataset.tabBtn));
    });

    document.querySelectorAll("[data-replay-btn]").forEach((btn) => {
      btn.addEventListener("click", () => this.runReplay(btn.dataset.replayBtn));
    });

    const mandateForm = document.querySelector("#mandate-form");
    if (mandateForm) {
      mandateForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const maxAmount = Number(document.querySelector("#mandate-max")?.value);
        const cats = String(document.querySelector("#mandate-categories")?.value || "")
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean);
        const requireAgentFacts = Boolean(document.querySelector("#mandate-facts")?.checked);
        const requirePinnedHash = Boolean(document.querySelector("#mandate-hash")?.checked);
        const res = this.updateMandate({ maxAmount, allowedCategories: cats, requireAgentFacts, requirePinnedHash });
        const fb = document.querySelector("#mandate-feedback");
        if (fb) {
          fb.textContent = res.ok ? "Delegation mandate updated." : res.reason;
          fb.className = res.ok ? "feedback ok" : "feedback err";
        }
      });
    }

    const presetWrap = document.querySelector("#audit-presets");
    if (presetWrap) {
      presetWrap.innerHTML = "";
      for (const preset of App.PRESETS) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "preset-btn";
        b.textContent = preset.label;
        b.addEventListener("click", () => {
          const urlInput = document.querySelector("#audit-url-input");
          const amtInput = document.querySelector("#audit-amount-input");
          if (urlInput) urlInput.value = preset.url;
          if (amtInput) amtInput.value = String(preset.amount);
          this.auditUrl(preset.url, preset.amount, preset.category, { userInitiated: true });
        });
        presetWrap.append(b);
      }
    }

    const auditForm = document.querySelector("#audit-form");
    if (auditForm) {
      auditForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const url = document.querySelector("#audit-url-input")?.value || "";
        const amount = Number(document.querySelector("#audit-amount-input")?.value || 55);
        const status = document.querySelector("#audit-status");
        if (status) status.textContent = `Fetching and auditing ${url} over browser CORS…`;
        const res = await this.auditUrl(url, amount, "security-hardware", { userInitiated: true });
        if (status) {
          status.textContent = res.ok
            ? `Completed: Trust Score ${res.audit.trustScore}/100 (${res.audit.verdict}) · ${res.audit.findings.length} finding(s).`
            : `Audit error: ${res.reason}`;
          status.className = res.ok ? "feedback ok" : "feedback err";
        }
      });
    }

    const loadAttBtn = document.querySelector("#btn-load-attestation");
    if (loadAttBtn) {
      loadAttBtn.addEventListener("click", () => {
        const box = document.querySelector("#attestation-input");
        const st = document.querySelector("#attestation-verify-status");
        if (!this.latestAttestation) {
          if (st) {
            st.textContent = "Run an audit or replay first to generate a signed attestation.";
            st.className = "feedback err";
          }
          return;
        }
        if (box) box.value = JSON.stringify(this.latestAttestation, null, 2);
        if (st) {
          st.textContent = "Loaded latest signed attestation. Click Verify Ed25519 Signature.";
          st.className = "feedback";
        }
      });
    }

    const verifyAttBtn = document.querySelector("#btn-verify-attestation");
    if (verifyAttBtn) {
      verifyAttBtn.addEventListener("click", async () => {
        const box = document.querySelector("#attestation-input");
        const st = document.querySelector("#attestation-verify-status");
        let parsed;
        try {
          parsed = JSON.parse(box?.value || "");
        } catch {
          if (st) {
            st.textContent = "Invalid JSON. Paste a valid shieldweb-attestation-*.jsonld document.";
            st.className = "feedback err";
          }
          return;
        }
        const res = await SecurityEngine.verifySignedAttestation(parsed);
        if (st) {
          st.textContent = res.valid
            ? `PASS: ${res.reason} (verdict=${res.subject?.verdict}, score=${res.subject?.trustScore}/100)`
            : `FAIL: ${res.reason}`;
          st.className = res.valid ? "feedback ok" : "feedback err";
        }
      });
    }

    if (!this.latestAudit && REPLAY_SCENARIOS.verified?.fallbackAudit) {
      this.latestAudit = structuredClone(REPLAY_SCENARIOS.verified.fallbackAudit);
      this.latestMandateCheck = SecurityEngine.evaluateMandate(
        this.latestAudit,
        this.mandate,
        this.latestAudit.simulatedAmount || 55.0,
        "security-hardware",
      );
      SecurityEngine.buildSignedAttestation(this.latestAudit, this.latestMandateCheck).then((att) => {
        if (this.latestAudit?.hashes?.manifestSha256 === "offline-snapshot-verified") {
          this.latestAttestation = att;
        }
      });
    }

    this.render();
    this.loadOtariPolicy();
  }
}

App.page = new App();

if (typeof document !== "undefined") {
  App.page.bindUI();
}
