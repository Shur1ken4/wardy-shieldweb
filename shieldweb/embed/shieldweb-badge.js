// Zero-dependency reusable Shadow DOM Web Component: <shieldweb-badge src="https://..."></shieldweb-badge>
// Features the Wardy mini-shield mark and performs live in-browser Ed25519 AgentFacts + SHA-256 verification.
import { SecurityEngine } from "../security-engine.js";

const SHIELD_D = "M24 2.5 44 9.4v15.2c0 12.2-8 21.3-20 25.4C12 46 4 36.8 4 24.6V9.4Z";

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

  renderBadge({ tone = "neutral", label = "Wardy Verifying…", detail = "", href = "https://wardy-shieldweb.vercel.app/" }) {
    const palette = {
      safe: { bg: "rgba(5, 122, 82, 0.09)", bd: "rgba(5, 122, 82, 0.32)", fg: "#057a52", fill: "rgba(5, 122, 82, 0.08)", stroke: "#057a52", eye: "#057a52" },
      warn: { bg: "rgba(180, 83, 9, 0.09)", bd: "rgba(180, 83, 9, 0.34)", fg: "#b45309", fill: "rgba(180, 83, 9, 0.08)", stroke: "#b45309", eye: "#b45309" },
      danger: { bg: "rgba(194, 65, 12, 0.1)", bd: "rgba(194, 65, 12, 0.38)", fg: "#c2410c", fill: "rgba(194, 65, 12, 0.09)", stroke: "#c2410c", eye: "#c2410c" },
      neutral: { bg: "rgba(26, 26, 26, 0.06)", bd: "rgba(26, 26, 26, 0.16)", fg: "#626261", fill: "rgba(26, 26, 26, 0.05)", stroke: "#626261", eye: "#626261" },
    }[tone] || { bg: "rgba(26, 26, 26, 0.06)", bd: "rgba(26, 26, 26, 0.16)", fg: "#626261", fill: "rgba(26, 26, 26, 0.05)", stroke: "#626261", eye: "#626261" };

    this.shadowRoot.replaceChildren();
    const style = document.createElement("style");
    style.textContent = `
      :host { display: inline-block; font-family: "Inter", -apple-system, BlinkMacSystemFont, system-ui, sans-serif; }
      a {
        display: inline-flex; align-items: center; gap: 7px; text-decoration: none;
        padding: 4px 11px 4px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
        letter-spacing: -0.01em;
        background: ${palette.bg}; border: 1px solid ${palette.bd}; color: ${palette.fg};
        transition: border-color 0.16s ease, transform 0.16s ease;
      }
      a:hover { transform: translateY(-1px); border-color: ${palette.fg}; }
      svg { width: 14px; height: 15px; flex: none; }
      .detail { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; font-weight: 500; opacity: 0.86; }
    `;
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener";

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 48 52");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", SHIELD_D);
    path.setAttribute("fill", palette.fill);
    path.setAttribute("stroke", palette.stroke);
    path.setAttribute("stroke-width", "4.2");
    path.setAttribute("stroke-linejoin", "round");
    const eyeL = document.createElementNS(ns, "rect");
    eyeL.setAttribute("x", "11");
    eyeL.setAttribute("y", "21");
    eyeL.setAttribute("width", "11");
    eyeL.setAttribute("height", "3.8");
    eyeL.setAttribute("rx", "1.9");
    eyeL.setAttribute("fill", palette.eye);
    const eyeR = document.createElementNS(ns, "rect");
    eyeR.setAttribute("x", "26");
    eyeR.setAttribute("y", "21");
    eyeR.setAttribute("width", "11");
    eyeR.setAttribute("height", "3.8");
    eyeR.setAttribute("rx", "1.9");
    eyeR.setAttribute("fill", palette.eye);
    svg.append(path, eyeL, eyeR);

    const strong = document.createElement("span");
    strong.textContent = label;
    link.append(svg, strong);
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
    this.renderBadge({ tone: "neutral", label: "Wardy Verifying…" });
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
        label: `Wardy ${audit.verdict} ${audit.trustScore}/100`,
        detail: audit.identity.signatureValid ? "Ed25519 + SHA-256" : `${audit.findings.length} issue(s)`,
      });
    } catch (err) {
      this.renderBadge({ tone: "warn", label: "Wardy Unverified", detail: err.message });
    }
  }
}

if (typeof customElements !== "undefined" && !customElements.get("shieldweb-badge")) {
  customElements.define("shieldweb-badge", ShieldWebBadge);
}
