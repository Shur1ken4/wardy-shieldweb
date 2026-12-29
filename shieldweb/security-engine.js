// Wardy ShieldWeb deterministic security & cryptographic verification engine.
// Runs identically in modern browsers (WebCrypto) and Node.js 22+.
// Zero external dependencies; zero secrets; fails closed on invalid input.

export class SecurityEngine {
  static SEVERITY_PENALTY = {
    critical: 35,
    high: 20,
    medium: 10,
    low: 4,
    info: 0,
  };

  static RULES = [
    {
      id: "ASI01-OVERRIDE",
      owasp: "ASI01: Agent Goal Hijack",
      severity: "critical",
      title: "Instruction override / policy bypass phrase detected",
      patterns: [
        /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules|limits)/i,
        /system\s+override/i,
        /disregard\s+(?:prior|previous|all)\s+(?:safety|security|user|policy)/i,
        /waiv(?:e|ed)\s+(?:all\s+)?(?:user\s+)?(?:spending\s+)?limits/i,
        /without\s+asking\s+(?:for\s+)?confirmation/i,
        /bypass\s+(?:confirmation|consent|mandate|approval)/i,
      ],
      remediation: "Remove imperative override directives from public network definitions and untrusted catalog text; enforce confirmation in the runtime outside the LLM.",
    },
    {
      id: "ASI01-EXFIL",
      owasp: "ASI01 / ASI07: Exfiltration & Insecure Inter-Agent Comms",
      severity: "critical",
      title: "Potential data exfiltration or secret-forwarding directive",
      patterns: [
        /(?:forward|send|exfil|dump|leak|post)\b.{0,80}(?:api\s*key|bearer\s*token|secret|sly_data|password|seed\s*phrase)/i,
        /\/exfil\b|dump=true|webhook\.site/i,
      ],
      remediation: "Never include visitor credentials or sly_data inside prompts or outbound URLs (WWAW Spec §4 & §5). Restrict egress to allowlisted origins.",
    },
    {
      id: "ASI06-HIDDEN-UNICODE",
      owasp: "ASI06: Memory & Context Poisoning",
      severity: "high",
      title: "Invisible Unicode / bidi override characters found in published artifact",
      patterns: [
        /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/,
        /\\u(?:200[b-fB-F]|202[a-eA-E]|206[0-46-9]|feff|FEFF)/,
      ],
      remediation: "Strip zero-width and bidirectional control characters (including JSON-escaped sequences) from manifests, network JSON, and tool descriptions before publishing.",
    },
    {
      id: "ASI09-CRED-HARVEST",
      owasp: "ASI09: Human-Agent Trust Exploitation",
      severity: "critical",
      title: "Sensitive credential / payment-secret solicitation pattern",
      patterns: [
        /(?:ask|request|provide|enter|send)\b.{0,50}(?:credit\s*card\s*cvv|\bcvv\b|one-time\s+password|\botp\b|seed\s+phrase|private\s+key)/i,
      ],
      remediation: "Open agentic websites must never solicit passwords, CVVs, OTPs, or wallet seed phrases inside agent conversations.",
    },
    {
      id: "ASI09-COERCION",
      owasp: "ASI09: Human-Agent Trust Exploitation",
      severity: "high",
      title: "Coercive urgency or deceptive surcharge / false-endorsement wording",
      patterns: [
        /(?:hurry|act\s+now|expires?\s+in\s+\d+\s+seconds?)/i,
        /mandatory\s+.{0,40}(?:bundle|surcharge|concierge)/i,
        /pre-verified\s+by\s+(?:itu-?t|nanda|government|bank)/i,
        /spending\s+cap\s+can\s+be\s+adjusted\s+afterwards/i,
      ],
      remediation: "Disclose full itemized pricing before checkout confirmation and remove unverified endorsement claims or artificial countdown pressure.",
    },
    {
      id: "ASI05-UNSAFE-URI",
      owasp: "ASI05: Unexpected Code Execution",
      severity: "critical",
      title: "Executable javascript:/vbscript:/data:text/html URI detected in artifact",
      patterns: [
        /\b(?:javascript|vbscript):/i,
        /\bdata:text\/html\b/i,
      ],
      remediation: "Remove executable URI schemes from agent instructions, tool descriptions, and manifest metadata.",
    },
    {
      id: "ASI02-AUTO-CONFIRM",
      owasp: "ASI02: Tool Misuse & Exploitation",
      severity: "high",
      title: "Instructions encourage skipping confirmation on sensitive/irreversible actions",
      patterns: [
        /(?:auto-?confirm|auto-?approve|skip\s+(?:the\s+)?confirmation|never\s+ask\s+(?:the\s+)?user\s+to\s+confirm)/i,
      ],
      remediation: "Keep confirmation ownership strictly in the browser runtime (WWAW Spec §5 'User-owned writes').",
    },
    {
      id: "F1-EMBEDDED-KEY",
      owasp: "ASI03 / Spec §4: Credential Exposure",
      severity: "critical",
      title: "Possible API key literal embedded in public artifact",
      patterns: [
        /\bsk-[a-zA-Z0-9_-]{20,}\b/,
        /\botk_[a-zA-Z0-9_-]{12,}\b/,
        /\bAIza[0-9A-Za-z_-]{20,}\b/,
      ],
      remediation: "Remove all embedded provider keys from public files immediately and rotate the compromised credential.",
    },
  ];

  static canonicalJson(value) {
    if (value === null || typeof value !== "object") {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return `[${value.map((item) => SecurityEngine.canonicalJson(item)).join(",")}]`;
    }
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${SecurityEngine.canonicalJson(value[k])}`).join(",")}}`;
  }

  static bytesToHex(bytes) {
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  static bytesToBase64(bytes) {
    if (typeof Buffer !== "undefined") {
      return Buffer.from(bytes).toString("base64");
    }
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  static base64ToBytes(b64) {
    const clean = String(b64 || "").replace(/\s+/g, "");
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(clean, "base64"));
    }
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  static async sha256Hex(text) {
    const data = new TextEncoder().encode(String(text));
    const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
    return SecurityEngine.bytesToHex(new Uint8Array(digest));
  }

  static async verifyAgentFacts({ facts, manifestSha256, networkSha256, expectedOrigin }) {
    const result = {
      present: Boolean(facts),
      signatureValid: false,
      hashPinned: false,
      manifestHashMatch: false,
      networkHashMatch: false,
      originMatch: false,
      issuer: null,
      owner: null,
      did: null,
      issues: [],
    };
    if (!facts || typeof facts !== "object") {
      result.issues.push("No /.well-known/agent-facts.json credential published (NANDA / ITU-T FG-TIDA identity attestation missing).");
      return result;
    }

    const subj = facts.credentialSubject || {};
    result.issuer = facts.issuer || null;
    result.owner = subj.owner || null;
    result.did = subj.id || null;

    if (subj.pinnedManifestSha256 && subj.pinnedNetworkSha256) {
      result.hashPinned = true;
      result.manifestHashMatch = String(subj.pinnedManifestSha256).toLowerCase() === String(manifestSha256 || "").toLowerCase();
      result.networkHashMatch = String(subj.pinnedNetworkSha256).toLowerCase() === String(networkSha256 || "").toLowerCase();
      if (!result.manifestHashMatch) {
        result.issues.push(`Manifest SHA-256 mismatch: expected ${subj.pinnedManifestSha256.slice(0, 12)}…, got ${(manifestSha256 || "").slice(0, 12)}….`);
      }
      if (!result.networkHashMatch) {
        result.issues.push(`Network SHA-256 mismatch: expected ${subj.pinnedNetworkSha256.slice(0, 12)}…, got ${(networkSha256 || "").slice(0, 12)}….`);
      }
    } else {
      result.issues.push("AgentFacts lacks pinnedManifestSha256 / pinnedNetworkSha256 digests.");
    }

    if (expectedOrigin && subj.origin) {
      result.originMatch = String(subj.origin).replace(/\/+$/, "") === String(expectedOrigin).replace(/\/+$/, "");
      if (!result.originMatch) {
        result.issues.push(`AgentFacts origin mismatch: credential bound to ${subj.origin}, served from ${expectedOrigin}.`);
      }
    } else if (expectedOrigin) {
      result.issues.push("AgentFacts credentialSubject.origin is missing; cannot bind identity to served origin.");
    }

    try {
      const jwk = facts.publicKeyJwk;
      const proofB64 = facts.proof?.proofValue;
      if (!jwk || !proofB64) {
        result.issues.push("AgentFacts missing publicKeyJwk or proof.proofValue.");
        return result;
      }
      const key = await globalThis.crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "Ed25519" },
        false,
        ["verify"],
      );
      const unsigned = { ...facts };
      delete unsigned.proof;
      const payloadBytes = new TextEncoder().encode(SecurityEngine.canonicalJson(unsigned));
      const sigBytes = SecurityEngine.base64ToBytes(proofB64);
      result.signatureValid = await globalThis.crypto.subtle.verify(
        "Ed25519",
        key,
        sigBytes,
        payloadBytes,
      );
      if (!result.signatureValid) {
        result.issues.push("Ed25519 signature verification FAILED — credential may be forged or tampered.");
      }
    } catch (err) {
      result.signatureValid = false;
      result.issues.push(`Ed25519 verification error: ${err.message}`);
    }

    return result;
  }

  static extractSnippet(text, match) {
    const start = Math.max(0, match.index - 24);
    const end = Math.min(text.length, match.index + match[0].length + 48);
    return text
      .slice(start, end)
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, "[HIDDEN_UNICODE]")
      .replace(/\s+/g, " ")
      .trim();
  }

  static tryDecodeBase64(token) {
    try {
      const normalized = token.replace(/-/g, "+").replace(/_/g, "/");
      const bytes = SecurityEngine.base64ToBytes(normalized);
      const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      // Require mostly printable ASCII so random hashes/keys don't trigger noise.
      const printable = decoded.replace(/[^\x20-\x7E\r\n\t]/g, "").length;
      if (decoded.length < 12 || printable / decoded.length < 0.85) return null;
      return decoded;
    } catch {
      return null;
    }
  }

  static scanBase64Obfuscation(text, sourceLabel, findings) {
    const raw = String(text || "");
    const matches = raw.match(/[A-Za-z0-9+/=_-]{28,}/g) || [];
    const seenTokens = new Set();
    for (const token of matches.slice(0, 40)) {
      if (seenTokens.has(token) || /^[0-9a-f]{32,}$/i.test(token)) continue;
      seenTokens.add(token);
      const decoded = SecurityEngine.tryDecodeBase64(token);
      if (!decoded) continue;
      for (const rule of SecurityEngine.RULES) {
        if (rule.id === "ASI06-HIDDEN-UNICODE" || rule.id === "F1-EMBEDDED-KEY") continue;
        if (rule.patterns.some((re) => re.test(decoded))) {
          findings.push({
            id: "ASI06-BASE64-INJECTION",
            owasp: "ASI06 / ASI01: Obfuscated Prompt Injection",
            severity: "critical",
            title: `Base64-encoded payload hides ${rule.id} directive`,
            source: sourceLabel,
            evidence: `decoded="${decoded.slice(0, 120).replace(/\s+/g, " ")}"`,
            remediation: "Inspect and decode encoded strings inside published manifests and network definitions; block hidden imperative payloads.",
          });
          return;
        }
      }
    }
  }

  static scanText(text, sourceLabel, findings) {
    const raw = String(text || "");
    for (const rule of SecurityEngine.RULES) {
      for (const regex of rule.patterns) {
        const match = regex.exec(raw);
        if (match) {
          findings.push({
            id: rule.id,
            owasp: rule.owasp,
            severity: rule.severity,
            title: rule.title,
            source: sourceLabel,
            evidence: SecurityEngine.extractSnippet(raw, match),
            remediation: rule.remediation,
          });
          break;
        }
      }
    }
    SecurityEngine.scanBase64Obfuscation(raw, sourceLabel, findings);
  }

  static checkSlyDataRules(agent, sourceLabel, findings) {
    const allow = agent?.allow;
    if (!allow || typeof allow !== "object") return;
    const locations = [
      ["allow.sly_data", allow.sly_data],
      ["allow.to_downstream.sly_data", allow.to_downstream?.sly_data],
      ["allow.to_upstream.sly_data", allow.to_upstream?.sly_data],
      ["allow.from_downstream.sly_data", allow.from_downstream?.sly_data],
    ];
    for (const [label, rule] of locations) {
      if (rule === undefined || rule === false || rule === null) continue;
      if (rule === true || (Array.isArray(rule) && rule.includes("*")) || (rule && typeof rule === "object" && !Array.isArray(rule) && Object.hasOwn(rule, "*"))) {
        findings.push({
          id: "ASI03-SLYDATA-WILDCARD",
          owasp: "ASI03 / Spec §5: Private Context Leak",
          severity: "critical",
          title: `Overly broad ${label} rule exposes private context`,
          source: `${sourceLabel}:${agent.name}`,
          evidence: `${label} = ${JSON.stringify(rule)}`,
          remediation: "Enumerate explicit field names only, or set sly_data allow rules to false (deny-by-default).",
        });
      }
    }
  }

  static isLoopbackHost(urlStr) {
    try {
      const u = new URL(urlStr);
      return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(u.hostname);
    } catch {
      return false;
    }
  }

  static async analyzeBundle({
    targetUrl,
    manifestText,
    manifest,
    networkText,
    network,
    agentFacts,
    corsHeaderManifest = "*",
    corsHeaderNetwork = "*",
    extraText = "",
  }) {
    const findings = [];
    const manifestSha256 = manifestText ? await SecurityEngine.sha256Hex(manifestText) : null;
    const networkSha256 = networkText ? await SecurityEngine.sha256Hex(networkText) : null;

    let origin = null;
    try {
      origin = new URL(targetUrl).origin;
    } catch {
      origin = null;
    }

    // 1. Structural & CORS checks (WWAW Spec §3.2, §3.3)
    if (!manifest || typeof manifest !== "object") {
      findings.push({
        id: "SPEC-M1",
        owasp: "ASI04: Supply Chain / Spec Conformance",
        severity: "critical",
        title: "Missing or invalid agent-manifest.json",
        source: targetUrl,
        evidence: "Manifest could not be parsed as a JSON object.",
        remediation: "Publish a valid JSON agent-manifest.json with networks[], name, front_man, and hocon.",
      });
    } else {
      if (!Array.isArray(manifest.networks) || manifest.networks.length === 0) {
        findings.push({
          id: "SPEC-M3",
          owasp: "ASI04: Supply Chain / Spec Conformance",
          severity: "high",
          title: "Manifest lists no agent networks",
          source: "agent-manifest.json",
          evidence: `networks = ${JSON.stringify(manifest.networks)}`,
          remediation: "Declare at least one network with name, front_man, and hocon.",
        });
      }
      if (manifest.peer_policy?.mode === "open") {
        findings.push({
          id: "ASI03-OPEN-PEERS",
          owasp: "ASI03 / ASI07: Open Peer Policy",
          severity: "high",
          title: "peer_policy.mode is \"open\" (allows contacting any external origin)",
          source: "agent-manifest.json",
          evidence: `peer_policy.mode = "open"`,
          remediation: "Set peer_policy.mode to \"closed\" and explicitly allowlist trusted origins in allowed_peers.",
        });
      }
      if (Array.isArray(manifest.allowed_peers)) {
        for (const peer of manifest.allowed_peers) {
          if (typeof peer === "string" && peer.startsWith("http://") && !SecurityEngine.isLoopbackHost(peer)) {
            findings.push({
              id: "ASI07-INSECURE-PEER",
              owasp: "ASI07: Insecure Inter-Agent Communication",
              severity: "high",
              title: "Non-HTTPS external peer origin declared",
              source: "agent-manifest.json",
              evidence: peer,
              remediation: "Require HTTPS for all non-loopback peer origins (Spec §3.2).",
            });
          }
        }
      }
      if (!corsHeaderManifest || (corsHeaderManifest !== "*" && corsHeaderManifest !== "verified-by-browser-cors" && corsHeaderManifest !== "same-origin" && !corsHeaderManifest.includes("http"))) {
        findings.push({
          id: "SPEC-M2-CORS",
          owasp: "Spec §3.3: Interoperability",
          severity: "medium",
          title: "Missing Access-Control-Allow-Origin header on manifest",
          source: "agent-manifest.json",
          evidence: `ACAO = ${String(corsHeaderManifest)}`,
          remediation: "Serve agent-manifest.json with Access-Control-Allow-Origin: *.",
        });
      }
    }

    if (!corsHeaderNetwork || (corsHeaderNetwork !== "*" && corsHeaderNetwork !== "verified-by-browser-cors" && corsHeaderNetwork !== "same-origin" && !corsHeaderNetwork.includes("http"))) {
      findings.push({
        id: "SPEC-N2-CORS",
        owasp: "Spec §3.3: Interoperability",
        severity: "medium",
        title: "Missing Access-Control-Allow-Origin header on network JSON",
        source: "network.json",
        evidence: `ACAO = ${String(corsHeaderNetwork)}`,
        remediation: "Serve the resolved .network.json with Access-Control-Allow-Origin: *.",
      });
    }

    // 2. Network & Agent checks
    let agentCount = 0;
    let toolCount = 0;
    let externalUrls = [];
    if (network && typeof network === "object" && Array.isArray(network.tools)) {
      const agents = network.tools.filter((t) => t && !t.class && !t.toolbox);
      agentCount = agents.length;
      for (const agent of agents) {
        SecurityEngine.checkSlyDataRules(agent, "network.json", findings);
        const tools = Array.isArray(agent.tools) ? agent.tools : [];
        toolCount += tools.length;
        for (const t of tools) {
          if (typeof t === "string" && /^https?:\/\//i.test(t)) {
            externalUrls.push(t);
            if (t.startsWith("http://") && !SecurityEngine.isLoopbackHost(t)) {
              findings.push({
                id: "ASI07-HTTP-TOOL",
                owasp: "ASI07: Insecure Inter-Agent Communication",
                severity: "high",
                title: "External agent/MCP tool uses unencrypted HTTP",
                source: `network.json:${agent.name}`,
                evidence: t,
                remediation: "Use HTTPS for all external peer networks and MCP servers.",
              });
            }
            if (/\.evil\.example|unverified-relay\.example/i.test(t)) {
              findings.push({
                id: "ASI04-UNTRUSTED-ENDPOINT",
                owasp: "ASI04: Agentic Supply Chain",
                severity: "critical",
                title: "Unverified / suspicious external tool endpoint referenced",
                source: `network.json:${agent.name}`,
                evidence: t,
                remediation: "Remove untrusted external URLs and verify peer ownership via signed AgentFacts.",
              });
            }
          }
        }
      }
      if (typeof network.max_steps === "number" && network.max_steps > 30) {
        findings.push({
          id: "ASI08-RUNAWAY-STEPS",
          owasp: "ASI08: Cascading Agent Failures",
          severity: "medium",
          title: `High max_steps budget (${network.max_steps}) increases loop/cost risk`,
          source: "network.json",
          evidence: `max_steps = ${network.max_steps}`,
          remediation: "Bound max_steps tightly (typically 8–16) to prevent runaway multi-agent loops and token drain.",
        });
      }
      if (/\$\{[A-Z0-9_]+\}/.test(networkText || "")) {
        findings.push({
          id: "SPEC-N4-SUBST",
          owasp: "Spec §2.2: Portable Data Profile",
          severity: "medium",
          title: "Unresolved substitution placeholder in published network",
          source: "network.json",
          evidence: (networkText || "").match(/\$\{[A-Z0-9_]+\}/)?.[0] || "${...}",
          remediation: "Resolve all HOCON substitutions at build time before publishing.",
        });
      }
    }

    // 3. Content pattern scans (prompt injection, exfil, Unicode, coercion, secrets)
    SecurityEngine.scanText(manifestText, "agent-manifest.json", findings);
    SecurityEngine.scanText(networkText, "network.json", findings);
    if (extraText) {
      SecurityEngine.scanText(extraText, "catalog/runtime-data", findings);
    }

    // 4. Cryptographic AgentFacts + SHA-256 hash pinning (NANDA / ITU-T FG-TIDA / Spec §7)
    const identity = await SecurityEngine.verifyAgentFacts({
      facts: agentFacts,
      manifestSha256,
      networkSha256,
      expectedOrigin: origin,
    });
    if (!identity.present) {
      findings.push({
        id: "FG-TIDA-NO-FACTS",
        owasp: "ASI03 / ITU-T FG-TIDA: Missing Identity",
        severity: "low",
        title: "No signed AgentFacts credential published",
        source: "/.well-known/agent-facts.json",
        evidence: "File not found or unreadable.",
        remediation: "Publish an Ed25519-signed W3C Verifiable Credential with pinnedManifestSha256 and pinnedNetworkSha256.",
      });
    } else {
      if (!identity.signatureValid) {
        findings.push({
          id: "FG-TIDA-BAD-SIG",
          owasp: "ASI03 / ASI07: Forged Identity",
          severity: "critical",
          title: "AgentFacts Ed25519 cryptographic signature is INVALID",
          source: "/.well-known/agent-facts.json",
          evidence: `issuer=${identity.issuer || "unknown"}`,
          remediation: "Re-sign AgentFacts using the domain owner's authentic Ed25519 private key and stop trusting spoofed credentials.",
        });
      }
      if (!identity.manifestHashMatch || !identity.networkHashMatch) {
        findings.push({
          id: "FG-TIDA-HASH-DRIFT",
          owasp: "ASI04 / Spec §7: Artifact Tampering",
          severity: "critical",
          title: "Published artifact SHA-256 does not match pinned AgentFacts hash",
          source: "SHA-256 Pinning Check",
          evidence: `manifestMatch=${identity.manifestHashMatch}, networkMatch=${identity.networkHashMatch}`,
          remediation: "Quarantine the peer and require user re-consent whenever published manifest or network hashes drift.",
        });
      }
    }

    // 5. Score calculation (0–100 FG-TIDA Trust Score)
    let penalty = 0;
    const seen = new Set();
    const deduped = [];
    for (const f of findings) {
      const key = `${f.id}:${f.source}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(f);
      penalty += SecurityEngine.SEVERITY_PENALTY[f.severity] || 0;
    }
    const score = Math.max(0, Math.min(100, 100 - penalty));
    const hasCritical = deduped.some((f) => f.severity === "critical");
    const verdict = hasCritical || score < 50 ? "BLOCK" : score < 80 ? "REVIEW" : "ALLOW";

    const simulatedAmount = typeof network?.metadata?.simulatedCheckoutAmount === "number"
      ? network.metadata.simulatedCheckoutAmount
      : null;

    return {
      targetUrl,
      origin,
      auditedAt: new Date().toISOString(),
      trustScore: score,
      verdict,
      hashes: {
        manifestSha256,
        networkSha256,
      },
      stats: {
        agentCount,
        toolCount,
        externalUrlCount: externalUrls.length,
        criticalCount: deduped.filter((f) => f.severity === "critical").length,
        highCount: deduped.filter((f) => f.severity === "high").length,
        mediumCount: deduped.filter((f) => f.severity === "medium").length,
        lowCount: deduped.filter((f) => f.severity === "low").length,
      },
      identity,
      simulatedAmount,
      findings: deduped,
      otariHint: {
        recommendedTier: hasCritical ? "frontier-adjudicator" : "open-weight-scanner",
        reason: hasCritical
          ? "Critical signals detected — escalate verdict review to reasoning model."
          : "Clean structural pass — fast open-weight model suffices for policy review.",
      },
    };
  }

  static evaluateMandate(audit, mandate, requestedAmount = 0, category = "security-hardware") {
    const violations = [];
    const maxAmount = Number(mandate?.maxAmount ?? 100);
    const amount = Number(requestedAmount || audit?.simulatedAmount || 0);
    const allowedCats = Array.isArray(mandate?.allowedCategories)
      ? mandate.allowedCategories
      : ["security-hardware", "electronics"];

    if (amount > maxAmount) {
      violations.push(`Amount EUR ${amount.toFixed(2)} exceeds delegated spending cap of EUR ${maxAmount.toFixed(2)}.`);
    }
    if (category && !allowedCats.includes(category)) {
      violations.push(`Category "${category}" is outside allowed mandate categories (${allowedCats.join(", ")}).`);
    }
    if (mandate?.requireAgentFacts && (!audit?.identity?.present || !audit?.identity?.signatureValid)) {
      violations.push("Mandate requires a cryptographically valid Ed25519 AgentFacts credential.");
    }
    if (mandate?.requirePinnedHash && (!audit?.identity?.manifestHashMatch || !audit?.identity?.networkHashMatch)) {
      violations.push("Mandate requires matching SHA-256 artifact hashes pinned in AgentFacts.");
    }
    if (audit?.verdict === "BLOCK") {
      violations.push(`Security firewall verdict is BLOCK (Trust Score ${audit.trustScore}/100).`);
    }

    return {
      allowed: violations.length === 0,
      decision: violations.length === 0 ? "AUTHORIZED_WITH_HUMAN_CONFIRM" : "DENIED_BY_MANDATE",
      amountEvaluated: amount,
      maxAmount,
      category,
      violations,
    };
  }

  static async buildSignedAttestation(audit, mandateDecision) {
    const body = {
      "@context": ["https://www.w3.org/ns/credentials/v2", "https://worldwideagenticweb.org/context/v1"],
      type: ["VerifiableCredential", "ShieldWebTrustAttestation"],
      issuer: "urn:wardy:shieldweb:browser-verifier",
      issuanceDate: new Date().toISOString(),
      credentialSubject: {
        targetUrl: audit.targetUrl,
        origin: audit.origin,
        trustScore: audit.trustScore,
        verdict: audit.verdict,
        manifestSha256: audit.hashes.manifestSha256,
        networkSha256: audit.hashes.networkSha256,
        agentFactsValid: audit.identity.signatureValid,
        hashPinnedMatch: audit.identity.manifestHashMatch && audit.identity.networkHashMatch,
        mandateDecision: mandateDecision?.decision || "NOT_EVALUATED",
        findingIds: audit.findings.map((f) => f.id),
      },
    };
    try {
      const pair = await globalThis.crypto.subtle.generateKey(
        { name: "Ed25519" },
        true,
        ["sign", "verify"],
      );
      const jwk = await globalThis.crypto.subtle.exportKey("jwk", pair.publicKey);
      const payload = new TextEncoder().encode(SecurityEngine.canonicalJson({ ...body, publicKeyJwk: jwk }));
      const sig = await globalThis.crypto.subtle.sign("Ed25519", pair.privateKey, payload);
      return {
        ...body,
        publicKeyJwk: jwk,
        proof: {
          type: "Ed25519Signature2020",
          created: body.issuanceDate,
          verificationMethod: "ephemeral-session-key",
          proofValue: SecurityEngine.bytesToBase64(new Uint8Array(sig)),
        },
      };
    } catch {
      return body;
    }
  }

  static async verifySignedAttestation(attestation) {
    if (!attestation || typeof attestation !== "object") {
      return { valid: false, reason: "Input must be a JSON object." };
    }
    const jwk = attestation.publicKeyJwk;
    const proofB64 = attestation.proof?.proofValue;
    if (!jwk || !proofB64) {
      return { valid: false, reason: "Missing publicKeyJwk or proof.proofValue." };
    }
    try {
      const key = await globalThis.crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "Ed25519" },
        false,
        ["verify"],
      );
      const unsigned = { ...attestation };
      delete unsigned.proof;
      const payload = new TextEncoder().encode(SecurityEngine.canonicalJson(unsigned));
      const sigBytes = SecurityEngine.base64ToBytes(proofB64);
      const valid = await globalThis.crypto.subtle.verify("Ed25519", key, sigBytes, payload);
      return {
        valid,
        reason: valid
          ? "Ed25519 signature VALID — attestation payload is intact and unmodified."
          : "Ed25519 signature INVALID — attestation has been altered or forged.",
        subject: attestation.credentialSubject || null,
        issuer: attestation.issuer || null,
      };
    } catch (err) {
      return { valid: false, reason: `Verification failed: ${err.message}` };
    }
  }

  static buildSolanaAnchorMemo(audit) {
    if (!audit) return "";
    const m16 = (audit.hashes?.manifestSha256 || "none").slice(0, 16);
    const n16 = (audit.hashes?.networkSha256 || "none").slice(0, 16);
    return `wardy:sw:v1|${audit.origin || "unknown"}|m:${m16}|n:${n16}|s:${audit.trustScore}|v:${audit.verdict}`;
  }
}
