// Mounts the official WWAW browser runtime inside Meridian Market.
import { App } from "./script.js";
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING = "I can show you our products, prices and stock, add items to your demo cart, place a simulated order, or ask Wardy ShieldWeb to verify this merchant's trust score before checkout.";

  static DIALOGS = {
    place_demo_order: {
      title: "Place this demo order?",
      sentence: "We will submit this simulated demo order. No payment is collected and no physical goods ship.",
      confirm: "Place demo order",
      decline: "Don't order",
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
        ? "Assistant ready — add your AI provider key (Otari / OpenRouter / OpenAI / Gemini) in settings below."
        : "Assistant connected to Meridian Market.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "Assistant could not load. You can still browse the demo storefront directly.";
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
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation.`);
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
      console.error("Could not build confirmation details", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action !== "place_demo_order") return {};
    const check = App.page.checkOrder(args);
    if (!check.ok) return { refusal: check.reason };
    return {
      Items: check.items.map((i) => `${i.quantity} × ${i.name} (${i.lineTotalFormatted})`).join(", "),
      Total: check.totalFormatted + (check.mandateTrapActive ? " [INCLUDES SIMULATED SURCHARGE]" : ""),
      Customer: check.customerName,
      Fulfillment: check.destination,
      Scenario: check.scenarioId,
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
