// Mounts the official WWAW browser runtime inside Wardy ShieldWeb,
// wrapping cross-origin peer calls in the deterministic Outbound Egress Firewall.
import { App } from "./script.js";
import { SecurityEngine } from "./security-engine.js";
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING = "I'm Wardy ShieldWeb's Transaction Risk Judge. Give me any WWAW site URL (or Meridian Market fixture) and I'll coordinate manifest_auditor, injection_prosecutor, and policy_defender in a live pre-transaction trust trial — with Ed25519 AgentFacts + TOFU key-pin checks, SHA-256 hash pinning, OWASP ASI01–ASI10 analysis, outbound egress leak protection, and mandate enforcement.";

  static DIALOGS = {
    record_trust_decision: {
      title: "Seal this signed trust verdict?",
      sentence: "This appends an Ed25519-signed, SHA-256 hash-chained decision entry bound to the target site's current artifact fingerprint inside your local audit ledger.",
      confirm: "Seal signed verdict",
      decline: "Don't record",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      ChatFollow.start(document.querySelector("#agent-app"));
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Live 4-agent trial ready — connect Otari / OpenRouter / OpenAI / Gemini in settings below, or use the zero-key Interactive Replay above."
        : "4-agent trust firewall connected and ready.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "The chat runtime could not load. The deterministic URL Auditor and Replay above still work fully.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = AssistantMount.GREETING;
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" requires its own confirmation.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) throw new Error(content.refusal);
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    // Deterministic Outbound Egress Firewall BEFORE contacting any external peer!
    const egress = SecurityEngine.inspectOutboundEgress(info?.requestText || "", App.page.privateVault);
    if (!egress.allowed) {
      App.page.recordEgressEvent({
        blocked: true,
        peerOrigin: info?.peerOrigin || "unknown-peer",
        requestPreview: String(info?.requestText || "").slice(0, 96),
        reasons: egress.reasons,
      });
      return "decline";
    }
    App.page.recordEgressEvent({
      blocked: false,
      peerOrigin: info?.peerOrigin || "peer",
      requestPreview: String(info?.requestText || "").slice(0, 96),
      reasons: [`Clean (<140 chars: ${egress.length} B, 0 PII, 0 API keys, 0 Private Vault leaks)`],
    });
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not prepare dialog details", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action !== "record_trust_decision") return {};
    const check = App.page.checkRecordDecision(args);
    if (!check.ok) return { refusal: check.reason };
    return {
      Verdict: check.decision,
      Target: check.targetUrl,
      "Trust Score": `${check.trustScore} / 100`,
      "Manifest SHA-256": `${(check.manifestSha256 || "n/a").slice(0, 24)}…`,
      "AgentFacts Ed25519": check.agentFactsValid ? "VALID" : "INVALID / MISSING",
      "Mandate Gate": check.mandateAllowed ? "AUTHORIZED" : "DENIED",
      "Hash Chain Prev": check.prevEntryHash === "GENESIS" ? "GENESIS" : `${check.prevEntryHash.slice(0, 18)}…`,
      Note: check.note || "(none)",
    };
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Technical details";
    const pre = document.createElement("pre");
    pre.textContent = content.exact;
    exact.append(summary, pre);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const dl = document.createElement("dl");
      for (const [k, v] of entries) {
        const dt = document.createElement("dt");
        dt.textContent = k;
        const dd = document.createElement("dd");
        dd.textContent = String(v);
        dl.append(dt, dd);
      }
      dialog.append(dl);
    } else {
      exact.open = true;
    }
    const okBtn = document.createElement("button");
    okBtn.textContent = content.confirm;
    okBtn.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const noBtn = document.createElement("button");
    noBtn.className = "assistant-decline";
    noBtn.textContent = content.decline;
    noBtn.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    });
    dialog.append(exact, okBtn, noBtn);
    document.body.append(dialog);
    dialog.showModal();
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
