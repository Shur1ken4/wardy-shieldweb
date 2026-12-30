// Zero-dependency reusable Shadow DOM Web Component: <shieldweb-badge src="https://..."></shieldweb-badge>
// Embed on any Open Agentic Website to perform live browser-native WWAW v0.3 + Ed25519 AgentFacts + SHA-256 verification.
import { SecurityEngine } from "../security-engine.js";

class ShieldWebBadge extends HTMLElement {
  static get observedAttributes() {
    return ["src"];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.verify();
  }

  attributeChangedCallback() {
    if (this.isConnected) this.verify();
  }

  renderBadge({ tone = "neutral", label = "Checking WWAW Trust…", detail = "", href = "https://wardy-shieldweb.vercel.app/" }) {
    const colors = {
      safe: { bg: "#ecfdf5", bd: "#34d399", fg: "#065f46", dot: "#059669" },
      warn: { bg: "#fffbeb", bd: "#fbbf24", fg: "#92400e", dot: "#d97706" },
      danger: { bg: "#fef2f2", bd: "#f87171", fg: "#991b1b", dot: "#dc2626" },
      neutral: { bg: "#f1f5f9", bd: "#cbd5e1", fg: "#334155", dot: "#64748b" },
    }[tone] || { bg: "#f1f5f9", bd: "#cbd5e1", fg: "#334155", dot: "#64748b" };

    this.shadowRoot.replaceChildren();
    const style = document.createElement("style");
    style.textContent = `
      :host { display: inline-block; font-family: -apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif; }
      a {
        display: inline-flex; align-items: center; gap: 7px; text-decoration: none;
        padding: 4px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 700;
        background: ${colors.bg}; border: 1px solid ${colors.bd}; color: ${colors.fg};
      }
      a:hover { filter: brightness(0.97); }
      .dot { width: 7px; height: 7px; border-radius: 50%; background: ${colors.dot}; flex: none; }
      .detail { font-weight: 500; opacity: 0.88; }
    `;
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener";
    const dot = document.createElement("span");
    dot.className = "dot";
    const strong = document.createElement("span");
    strong.textContent = label;
    link.append(dot, strong);
    if (detail) {
      const det = document.createElement("span");
      det.className = "detail";
      det.textContent = `· ${detail}`;
      link.append(det);
    }
    this.shadowRoot.append(style, link);
  }

  async verify() {
    const rawSrc = this.getAttribute("src") || (typeof location !== "undefined" ? location.origin : "");
    if (!rawSrc) return;
    this.renderBadge({ tone: "neutral", label: "ShieldWeb Verifying…" });
    try {
      const resolvedUrl = new URL(
        rawSrc.endsWith(".json") ? rawSrc : `${rawSrc.replace(/\/+$/, "")}/agent-manifest.json`,
        typeof location !== "undefined" ? location.href : "https://wardy-shieldweb.vercel.app/",
      );
      if (resolvedUrl.protocol !== "https:" && resolvedUrl.protocol !== "http:") {
        throw new Error("Unsupported URL scheme");
      }
      const base = resolvedUrl.href;
      const mRes = await fetch(base, { mode: "cors", credentials: "omit" });
      if (!mRes.ok) throw new Error(`HTTP ${mRes.status}`);
      const mText = await mRes.text();
      const manifest = JSON.parse(mText);
      let nText = "";
      let network = null;
      if (manifest?.networks?.[0]?.hocon) {
        const nUrl = new URL(manifest.networks[0].hocon, new URL("./", base)).href;
        const nRes = await fetch(nUrl, { mode: "cors", credentials: "omit" });
        if (nRes.ok) {
          nText = await nRes.text();
          network = JSON.parse(nText);
        }
      }
      let agentFacts = null;
      try {
        const fUrl = new URL("/.well-known/agent-facts.json", new URL(base).origin).href;
        const fRes = await fetch(fUrl, { mode: "cors", credentials: "omit" });
        if (fRes.ok) agentFacts = await fRes.json();
      } catch {
        agentFacts = null;
      }
      const audit = await SecurityEngine.analyzeBundle({
        targetUrl: base,
        manifestText: mText,
        manifest,
        networkText: nText,
        network,
        agentFacts,
        corsHeaderManifest: "verified-by-browser-cors",
        corsHeaderNetwork: "verified-by-browser-cors",
      });
      const tone = audit.verdict === "ALLOW" ? "safe" : (audit.verdict === "REVIEW" ? "warn" : "danger");
      this.renderBadge({
        tone,
        label: `ShieldWeb ${audit.verdict} (${audit.trustScore}/100)`,
        detail: audit.identity.signatureValid ? "Ed25519 + SHA-256 Pinned" : `${audit.findings.length} finding(s)`,
      });
    } catch (err) {
      this.renderBadge({ tone: "warn", label: "ShieldWeb Unverified", detail: err.message });
    }
  }
}

if (typeof customElements !== "undefined" && !customElements.get("shieldweb-badge")) {
  customElements.define("shieldweb-badge", ShieldWebBadge);
}
