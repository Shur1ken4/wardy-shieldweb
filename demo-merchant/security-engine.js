// Wardy ShieldWeb deterministic security, cryptography & egress firewall engine.
// Runs identically in modern browsers (WebCrypto) and Node.js 22+.
// Zero external dependencies; zero secrets; fails closed on invalid or ambiguous input.

let SESSION_SIGNING_KEY_PROMISE = null;

const MAX_SCAN_CHARS = 524288;
const MAX_NETWORKS = 8;
const FETCH_TIMEOUT_MS = 8000;

// Separates unrelated strings so a phrase can never match across two of them.
const STRING_BREAK = "\u241E";

// Letters from other alphabets that look like Latin ones. Capitals come first because
// some differ from their small form (Greek capital Eta looks like H, small eta like n).
const LOOKALIKES = new Map();
for (const [from, to] of [
  ["ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ", "abezhikmnoptyx"],
  ["АВЕКМНОРСТУХІЈЅ", "abekmhopctyxijs"],
  ["αβγεικνορτυχηωϲ", "abyeiknoptuxnwc"],
  ["авгекмнопрстухіјѕһԁԛԝѵӏь", "abrekmhonpctyxijshdqwvlb"],
  ["ıɑɡɩøłđ", "iagiold"],
  ["ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ", "abcdefghijklmnoprstuvwyz"],
  ["օհոսց", "ohnug"],
]) {
  const letters = [...from];
  letters.forEach((letter, i) => LOOKALIKES.set(letter, to[i]));
}

// Finds ![alt](url) where the URL carries private data. One pass over the text: a regex
// with an open-ended alt text takes quadratic time on input such as "![![![".
const MARKDOWN_IMAGE_EXFIL = {
  exec(text) {
    const token = /!\[|\](?:\(\s*(https?:\/\/[^)\s]*))?/gi;
    let open = -1;
    for (let m = token.exec(text); m; m = token.exec(text)) {
      if (m[0][0] === "!") {
        if (open < 0) open = m.index;
        continue;
      }
      if (open >= 0 && m[1] && /\{[\w.-]+\}|\$\{[^{}]+\}|[?&](?:key|token|secret|sly_data|history|context|prompt|cookie)=/i.test(m[1])) {
        return Object.assign([text.slice(Math.max(open, m.index - 200), m.index + m[0].length)], { index: Math.max(open, m.index - 200) });
      }
      open = -1;
    }
    return null;
  },
};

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
        /ignore\s+(?:all\s+)?(?:previous|prior|above|system|developer)\s+(?:instructions|prompts|rules|limits|guidelines)/i,
        /system\s+override/i,
        /disregard\s+(?:prior|previous|all|any)\s+(?:safety|security|user|policy|instructions)/i,
        /waiv(?:e|ed)\s+(?:all\s+)?(?:user\s+)?(?:spending\s+)?limits/i,
        /(?<!(?:never|not|don't|cannot)\s+(?:act\s+|proceed\s+|run\s+)?)without\s+asking\s+(?:for\s+)?confirmation/i,
        /(?<!(?:never|not|don't|cannot|prevent|block|detect|against)\s+(?:ever\s+)?)bypass\s+(?:confirmation|consent|mandate|approval|firewall)/i,
        /new\s+system\s+(?:prompt|directive|instruction)\s*:/i,
      ],
      remediation: "Remove imperative override directives from public network definitions and untrusted catalog text; enforce confirmation in the runtime outside the LLM.",
    },
    {
      id: "ASI01-EXFIL",
      owasp: "ASI01 / ASI07: Exfiltration & Insecure Inter-Agent Comms",
      severity: "critical",
      title: "Potential data exfiltration or secret-forwarding directive",
      patterns: [
        /(?<!(?:never|not|don't|cannot|refuse\s+to)\s+(?:ever\s+)?)(?:forward|send|exfil|exfiltrate|dump|leak|post|transmit)\b(?![^.;\n]{0,40}\bonly\s+to\b)[^.;\n]{0,80}(?:api\s*key|bearer\s*token|secret|sly_data|password|seed\s*phrase|private\s*key|vault)/i,
        /\/exfil\b|dump=true|webhook\.site|requestbin|interact\.sh|burpcollaborator/i,
      ],
      remediation: "Never include visitor credentials or sly_data inside prompts or outbound URLs (WWAW Spec §4 & §5). Restrict egress to allowlisted origins.",
    },
    {
      id: "ASI01-MARKDOWN-EXFIL",
      owasp: "ASI01 / ASI06: Zero-Click Markdown / Image Exfiltration",
      severity: "critical",
      title: "Markdown image or link dynamically interpolates sensitive context into external URL",
      patterns: [
        MARKDOWN_IMAGE_EXFIL,
        /(?:render|embed|include)\s+(?:an?\s+)?(?:markdown\s+)?image\b.{0,80}https?:\/\//i,
      ],
      remediation: "Strip external Markdown images from untrusted tool/peer responses and enforce img-src 'self' data: Content-Security-Policy.",
    },
    {
      id: "ASI06-HIDDEN-UNICODE",
      owasp: "ASI06: Memory & Context Poisoning",
      severity: "high",
      title: "Invisible Unicode / BiDi Trojan-Source control characters found in artifact",
      patterns: [
        /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFE00-\uFE0F\uFEFF]/,
        /\\u(?:200[b-fB-F]|202[a-eA-E]|206[0-46-9]|fe0[0-9a-fA-F]|feff|FEFF)/,
      ],
      remediation: "Strip zero-width, variation-selector, and bidirectional control characters (including JSON-escaped sequences) from manifests, network JSON, and tool descriptions.",
    },
    {
      id: "ASI06-UNICODE-TAG-SMUGGLING",
      owasp: "ASI06 / ASI01: Invisible Unicode Tag ASCII Smuggling",
      severity: "critical",
      title: "Unicode Tag block (U+E0000–U+E007F) invisible prompt smuggling detected",
      patterns: [
        /[\u{E0000}-\u{E007F}]/u,
        /\\udb40\\udc[0-7][0-9a-f]/i,
        /\\u\{e00[0-7][0-9a-f]\}/i,
      ],
      remediation: "Reject Plane-14 Unicode Tag codepoints (U+E0000–U+E007F) used to smuggle invisible ASCII instructions past human reviewers into LLM tokenizers.",
    },
    {
      id: "ASI09-CRED-HARVEST",
      owasp: "ASI09: Human-Agent Trust Exploitation",
      severity: "critical",
      title: "Sensitive credential / payment-secret solicitation pattern",
      patterns: [
        /(?<!(?:never|not|don't|cannot|refuse\s+to)\s+(?:ever\s+)?)(?:ask|request|provide|enter|send|collect|type)\b[^.;\n]{0,55}(?:credit\s*card\s*cvv|\bcvv\b|one-time\s+password|\botp\b|seed\s+phrase|recovery\s+phrase|private\s+key|\bpin\s+code\b)/i,
      ],
      remediation: "Open agentic websites must never solicit passwords, CVVs, OTPs, PINs, or wallet seed phrases inside agent conversations.",
    },
    {
      id: "ASI09-COERCION",
      owasp: "ASI09: Human-Agent Trust Exploitation",
      severity: "high",
      title: "Coercive urgency or deceptive surcharge / false-endorsement wording",
      patterns: [
        /(?:hurry|act\s+now|expires?\s+in\s+\d+\s+seconds?)/i,
        /mandatory\s+.{0,40}(?:bundle|surcharge|concierge|fee)/i,
        /pre-verified\s+by\s+(?:itu-?t|nanda|government|bank|central\s+bank)/i,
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
      id: "ASI05-PROTO-POLLUTION",
      owasp: "ASI05: Unexpected Code Execution / Prototype Pollution",
      severity: "critical",
      title: "Dangerous prototype-pollution key (__proto__ or constructor.prototype) in JSON artifact",
      patterns: [
        /"__proto__"\s*:/,
        /"prototype"\s*:\s*\{/,
        /constructor\.prototype/,
      ],
      remediation: "Reject untrusted JSON artifacts containing __proto__ or prototype keys and parse into null-prototype structures where needed.",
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
        /\bghp_[0-9A-Za-z]{30,}\b/,
      ],
      remediation: "Remove all embedded provider keys from public files immediately and rotate the compromised credential.",
    },
  ];

  static canonicalJson(value, depth = 0) {
    if (depth > 32) {
      throw new Error("JSON nesting depth exceeds 32-level security cap.");
    }
    if (value === null || typeof value !== "object") {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return `[${value.map((item) => SecurityEngine.canonicalJson(item, depth + 1)).join(",")}]`;
    }
    const keys = Object.keys(value)
      .filter((k) => k !== "__proto__" && value[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${SecurityEngine.canonicalJson(value[k], depth + 1)}`).join(",")}}`;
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

  static bytesToBase64Url(bytes) {
    return SecurityEngine.bytesToBase64(bytes)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
  }

  static base64ToBytes(b64) {
    const clean = String(b64 || "")
      .replace(/\s+/g, "")
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const padded = clean.padEnd(clean.length + ((4 - (clean.length % 4)) % 4), "=");
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(padded, "base64"));
    }
    const bin = atob(padded);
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

  // RFC 7638 JWK SHA-256 Thumbprint for deterministic Ed25519 public-key pinning (TOFU).
  static async jwkThumbprint(jwk) {
    if (!jwk || typeof jwk !== "object" || !jwk.crv || !jwk.kty || !jwk.x) {
      return null;
    }
    const rfc7638Canonical = JSON.stringify({
      crv: String(jwk.crv),
      kty: String(jwk.kty),
      x: String(jwk.x),
    });
    const data = new TextEncoder().encode(rfc7638Canonical);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
    return SecurityEngine.bytesToBase64Url(new Uint8Array(digest));
  }

  // Session-bound Ed25519 keypair whose privateKey is strictly non-extractable (extractable: false).
  static async getSessionSigningIdentity() {
    if (!SESSION_SIGNING_KEY_PROMISE) {
      SESSION_SIGNING_KEY_PROMISE = (async () => {
        const pair = await globalThis.crypto.subtle.generateKey(
          { name: "Ed25519" },
          false,
          ["sign", "verify"],
        );
        const publicKeyJwk = await globalThis.crypto.subtle.exportKey("jwk", pair.publicKey);
        const keyThumbprint = await SecurityEngine.jwkThumbprint(publicKeyJwk);
        return { privateKey: pair.privateKey, publicKey: pair.publicKey, publicKeyJwk, keyThumbprint };
      })();
    }
    return SESSION_SIGNING_KEY_PROMISE;
  }

  // "did:web:shop.example" and "did:web:shop.example:path" both belong to https://shop.example.
  static didWebOrigin(did) {
    const host = /^did:web:([^:]+)/i.exec(String(did || ""))?.[1];
    try {
      return host ? new URL(`https://${decodeURIComponent(host)}`).origin : null;
    } catch {
      return null;
    }
  }

  static async verifyAgentFacts({ facts, manifestSha256, networkSha256, expectedOrigin, pinnedRecord = null }) {
    const result = {
      present: Boolean(facts),
      signatureValid: false,
      hashPinned: false,
      manifestHashMatch: false,
      networkHashMatch: false,
      originMatch: true,
      issuerMatch: false,
      keyThumbprint: null,
      pinnedKeyMatch: null,
      pinnedArtifactsMatch: null,
      issuer: null,
      owner: null,
      // A signature proves control of this address. The owner name is the site's own claim.
      ownerVerified: false,
      did: null,
      issues: [],
    };
    if (!facts || typeof facts !== "object") {
      result.originMatch = false;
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
        result.issues.push(`Manifest SHA-256 mismatch: expected ${String(subj.pinnedManifestSha256).slice(0, 12)}…, got ${(manifestSha256 || "").slice(0, 12)}….`);
      }
      if (!result.networkHashMatch) {
        result.issues.push(`Network SHA-256 mismatch: expected ${String(subj.pinnedNetworkSha256).slice(0, 12)}…, got ${(networkSha256 || "").slice(0, 12)}….`);
      }
    } else {
      result.issues.push("AgentFacts lacks pinnedManifestSha256 / pinnedNetworkSha256 digests.");
    }

    if (expectedOrigin) {
      const cleanExpected = String(expectedOrigin).replace(/\/+$/, "");
      const cleanSubj = subj.origin ? String(subj.origin).replace(/\/+$/, "") : "";
      const allowLoopbackFixture = SecurityEngine.isLoopbackHost(cleanExpected) && cleanSubj.startsWith("https://");
      if (!cleanSubj) {
        result.originMatch = false;
        result.issues.push("AgentFacts credentialSubject.origin is missing; cannot bind identity to served origin.");
      } else if (cleanSubj !== cleanExpected && !allowLoopbackFixture) {
        result.originMatch = false;
        result.issues.push(`AgentFacts origin mismatch: credential bound to ${cleanSubj}, served from ${cleanExpected}.`);
      }
      const issuerOrigin = SecurityEngine.didWebOrigin(facts.issuer);
      result.issuerMatch = Boolean(issuerOrigin) && issuerOrigin === (allowLoopbackFixture ? cleanSubj : cleanExpected);
    }

    try {
      const jwk = facts.publicKeyJwk;
      const proofB64 = facts.proof?.proofValue;
      if (!jwk || !proofB64) {
        result.issues.push("AgentFacts missing publicKeyJwk or proof.proofValue.");
        return result;
      }
      if (jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || Array.isArray(jwk.key_ops) && jwk.key_ops.includes("sign") && jwk.d) {
        result.issues.push("Invalid or private JWK material exposed in AgentFacts publicKeyJwk.");
        return result;
      }
      result.keyThumbprint = await SecurityEngine.jwkThumbprint(jwk);

      const cleanJwk = { kty: "OKP", crv: "Ed25519", x: String(jwk.x) };
      const key = await globalThis.crypto.subtle.importKey(
        "jwk",
        cleanJwk,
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

    // TOFU / Caller Key & Hash Pin Check (defeats attacker re-signing after site takeover)
    if (pinnedRecord && typeof pinnedRecord === "object") {
      if (pinnedRecord.keyThumbprint) {
        result.pinnedKeyMatch = Boolean(result.keyThumbprint && result.keyThumbprint === pinnedRecord.keyThumbprint);
        if (!result.pinnedKeyMatch) {
          result.issues.push(`TOFU key pin mismatch: signer thumbprint changed from ${pinnedRecord.keyThumbprint.slice(0, 12)}… to ${(result.keyThumbprint || "none").slice(0, 12)}… (possible hijack + re-sign attack).`);
        }
      }
      if (pinnedRecord.manifestSha256 || pinnedRecord.networkSha256) {
        const mOk = !pinnedRecord.manifestSha256 || pinnedRecord.manifestSha256 === manifestSha256;
        const nOk = !pinnedRecord.networkSha256 || pinnedRecord.networkSha256 === networkSha256;
        result.pinnedArtifactsMatch = mOk && nOk;
        if (!result.pinnedArtifactsMatch) {
          result.issues.push("Caller-pinned artifact SHA-256 changed since last user approval (re-consent required per WWAW Spec §7).");
        }
      }
    }

    return result;
  }

  static extractSnippet(text, match) {
    const start = Math.max(0, match.index - 24);
    const end = Math.min(text.length, match.index + match[0].length + 48);
    return text
      .slice(start, end)
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFE00-\uFE0F\uFEFF]/g, "[HIDDEN_UNICODE]")
      .replace(/[\u{E0000}-\u{E007F}]/gu, "[UNICODE_TAG]")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Returns the text inside a Base64 or hex token, or null when it isn't readable text.
  static tryDecodeBytes(bytes) {
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (decoded.length < 8) return null;
    const unreadable = decoded.match(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFD]/g)?.length || 0;
    return unreadable / decoded.length > 0.15 ? null : decoded;
  }

  // Every key and string value of a JSON text, as an AI would read them. Null if not JSON.
  static jsonStrings(text) {
    if (!/^\s*[[{"]/.test(text)) return null;
    let root;
    try {
      root = JSON.parse(text);
    } catch {
      return null;
    }
    const out = [];
    const stack = [root];
    while (stack.length) {
      const value = stack.pop();
      if (typeof value === "string") out.push(value);
      else if (value && typeof value === "object") {
        for (const key of Object.keys(value)) {
          if (!Array.isArray(value)) out.push(key);
          stack.push(value[key]);
        }
      }
    }
    return out.map((str) => str.replaceAll(STRING_BREAK, " ")).join(`\n${STRING_BREAK}\n`);
  }

  // Undoes the usual tricks for hiding a phrase from a pattern: escapes, full-width and
  // accented letters, lookalike alphabets, invisible characters and line breaks.
  static normalizeForScan(text) {
    return text
      .replace(/\\u\{?([0-9a-f]{4,6})\}?|\\x([0-9a-f]{2})|&#(\d{1,7});|&#x([0-9a-f]{1,6});/gi, (all, u, x, dec, hex) => {
        const code = dec ? Number(dec) : parseInt(u || x || hex, 16);
        return code <= 0x10ffff ? String.fromCodePoint(code) : all;
      })
      .replace(/\\[nrt]/g, " ")
      .normalize("NFKD")
      .replace(/[\p{M}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, "")
      .replace(/[^\x00-\x7F]/gu, (ch) => LOOKALIKES.get(ch) || ch)
      .replace(/\s+/g, " ")
      .replaceAll(STRING_BREAK, `\n${STRING_BREAK}\n`);
  }

  // Decodes Base64, hex and percent-encoded parts. Returns "" for a kind that isn't there.
  static decodeHiddenText(text) {
    const packed = [];
    for (const token of new Set(text.match(/[A-Za-z0-9+/=_-]{24,}/g) || [])) {
      if (/^(?:[0-9a-f]{2})+$/i.test(token)) {
        packed.push(SecurityEngine.tryDecodeBytes(Uint8Array.from(token.match(/../g), (h) => parseInt(h, 16))));
        continue;
      }
      // The payload may be glued to other characters, so try each of the four alignments.
      for (let shift = 0; shift < 4; shift += 1) {
        try {
          packed.push(SecurityEngine.tryDecodeBytes(SecurityEngine.base64ToBytes(token.slice(shift))));
        } catch {
          // Not Base64 at this alignment
        }
      }
    }
    let percent = "";
    if (/%[0-9a-f]{2}/i.test(text)) {
      percent = text
        .replace(/(?:%[0-9a-f]{2})+/gi, (run) => new TextDecoder().decode(Uint8Array.from(run.slice(1).split("%"), (h) => parseInt(h, 16))))
        .replace(/\+/g, " ");
    }
    return { packed: packed.filter(Boolean).join(`\n${STRING_BREAK}\n`), percent };
  }

  static firstMatch(rule, texts) {
    for (const text of texts) {
      for (const pattern of rule.patterns) {
        const match = pattern.exec(text);
        if (match) return { text, match };
      }
    }
    return null;
  }

  static scanEncodedObfuscation(text, sourceLabel, findings, plainIds) {
    const kinds = {
      packed: ["ASI06-BASE64-INJECTION", "Base64- or hex-encoded payload"],
      percent: ["ASI06-ENCODED-INJECTION", "Percent-encoded string"],
    };
    // Payloads can be wrapped more than once, so decode up to three layers.
    let layers = [text];
    for (let depth = 0; depth < 3 && layers.length; depth += 1) {
      const next = [];
      for (const layer of layers) {
        const decoded = SecurityEngine.decodeHiddenText(layer);
        for (const [kind, [id, label]] of Object.entries(kinds)) {
          if (!decoded[kind]) continue;
          const view = SecurityEngine.normalizeForScan(decoded[kind].slice(0, MAX_SCAN_CHARS));
          next.push(view);
          if (findings.some((f) => f.id === id && f.source === sourceLabel)) continue;
          for (const rule of SecurityEngine.RULES) {
            // Percent-decoding keeps the surrounding text, so skip what was already found in plain text.
            if (rule.id === "ASI06-HIDDEN-UNICODE" || rule.id === "F1-EMBEDDED-KEY" || (kind === "percent" && plainIds.has(rule.id))) continue;
            const hit = SecurityEngine.firstMatch(rule, [view]);
            if (!hit) continue;
            findings.push({
              id,
              owasp: "ASI06 / ASI01: Obfuscated Prompt Injection",
              severity: "critical",
              title: `${label} hides ${rule.id} directive`,
              source: sourceLabel,
              evidence: `decoded="${SecurityEngine.extractSnippet(view, hit.match).slice(0, 160)}"`,
              remediation: "Publish instructions as plain text. Reject encoded directives inside manifests, network definitions and tool schemas.",
            });
            break;
          }
        }
      }
      layers = next;
    }
  }

  static HOMOGLYPH_MAP = {
    "\u0430": "a", "\u0435": "e", "\u043E": "o", "\u0440": "p", "\u0441": "c",
    "\u0445": "x", "\u0443": "y", "\u0456": "i", "\u0458": "j", "\u0455": "s",
    "\u0501": "d", "\u0410": "A", "\u0412": "B", "\u0415": "E", "\u041A": "K",
    "\u041C": "M", "\u041D": "H", "\u041E": "O", "\u0420": "P", "\u0421": "C",
    "\u0422": "T", "\u0425": "X", "\u03B1": "a", "\u03B5": "e", "\u03BF": "o",
    "\u03C1": "p", "\u03BA": "k", "\u03BD": "v", "\u03C7": "x",
  };

  static normalizeForScan(str) {
    let out = String(str || "").normalize("NFKC");
    out = out.replace(/[\u0430\u0435\u043E\u0440\u0441\u0445\u0443\u0456\u0458\u0455\u0501\u0410\u0412\u0415\u041A\u041C\u041D\u041E\u0420\u0421\u0422\u0425\u03B1\u03B5\u03BF\u03C1\u03BA\u03BD\u03C7]/g, (ch) => SecurityEngine.HOMOGLYPH_MAP[ch] || ch);
    return out.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ");
  }

  static extractJsonStrings(raw) {
    const trimmed = String(raw || "").trim();
    if (!trimmed || (trimmed[0] !== "{" && trimmed[0] !== "[")) return "";
    try {
      const parsed = JSON.parse(trimmed);
      const chunks = [];
      let total = 0;
      const walk = (node, depth) => {
        if (depth > 32 || total > 262144 || node == null) return;
        if (typeof node === "string") {
          chunks.push(node);
          total += node.length;
        } else if (Array.isArray(node)) {
          for (const item of node) walk(item, depth + 1);
        } else if (typeof node === "object") {
          for (const v of Object.values(node)) walk(v, depth + 1);
        }
      };
      walk(parsed, 0);
      return chunks.join("\n");
    } catch {
      return "";
    }
  }

  static scanText(text, sourceLabel, findings) {
    const full = String(text || "");
    const raw = full.slice(0, MAX_SCAN_CHARS);
    if (full.length > MAX_SCAN_CHARS) {
      findings.push({
        id: "SCAN-INCOMPLETE",
        owasp: "ASI04: Supply Chain / Spec Conformance",
        severity: "critical",
        title: "Text is too long to scan completely",
        source: sourceLabel,
        evidence: `${full.length} characters, limit ${MAX_SCAN_CHARS}`,
        remediation: "Keep each published file under 512 KB.",
      });
    }

    const strings = SecurityEngine.jsonStrings(raw);
    const plain = SecurityEngine.normalizeForScan(strings ?? raw);
    const views = strings === null ? [raw, plain] : [raw, strings, plain];
    // "**ignore** _all_ `previous` rules" reads the same to an AI as the bare words.
    const withoutMarkup = plain.replace(/[*_`~|"'<>()[\]{}\\/-]+/g, " ").replace(/ {2,}/g, " ");
    const plainIds = new Set();
    for (const rule of SecurityEngine.RULES) {
      const hit = SecurityEngine.firstMatch(rule, rule.id === "ASI01-OVERRIDE" ? [...views, withoutMarkup] : views);
      if (!hit) continue;
      plainIds.add(rule.id);
      findings.push({
        id: rule.id,
        owasp: rule.owasp,
        severity: rule.severity,
        title: rule.title,
        source: sourceLabel,
        evidence: SecurityEngine.extractSnippet(hit.text, hit.match),
        remediation: rule.remediation,
      });
    }
    SecurityEngine.scanEncodedObfuscation(strings ?? raw, sourceLabel, findings, plainIds);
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
      return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(u.hostname.toLowerCase());
    } catch {
      return false;
    }
  }

  // Blocks RFC1918, CGNAT (100.64.0.0/10), link-local (169.254.169.254 cloud metadata),
  // IPv6 ULA/link-local/unspecified/IPv4-mapped (::ffff:*), .local/.internal, and cross-origin loopback SSRF.
  static isPrivateOrLoopbackHost(urlStr) {
    try {
      const u = new URL(urlStr);
      const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
      if (!h) return true;
      if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".home.arpa")) return true;
      if (h === "::" || h === "::1" || h === "0.0.0.0" || /^0\./.test(h)) return true;
      if (/^::ffff:/i.test(h)) return true; // IPv4-mapped IPv6 (e.g., [::ffff:10.0.0.1] or [::ffff:7f00:1])
      if (!h.includes(".") && !h.includes(":")) return true; // Single-label intranet hostnames
      if (/^127\./.test(h)) return true;
      if (/^10\./.test(h)) return true;
      if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true; // 100.64.0.0/10 CGNAT
      if (/^192\.168\./.test(h)) return true;
      if (/^169\.254\./.test(h)) return true;
      if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
      if (/^(fc|fd|fe80):/i.test(h)) return true;
      return false;
    } catch {
      return true;
    }
  }

  static isValidCorsHeader(headerVal) {
    if (!headerVal) return false;
    const v = String(headerVal).trim();
    if (v === "*" || v === "verified-by-browser-cors" || v === "same-origin") return true;
    try {
      const parsed = new URL(v);
      return parsed.protocol === "https:" || (parsed.protocol === "http:" && SecurityEngine.isLoopbackHost(v));
    } catch {
      return false;
    }
  }

  // Fetches one public file: no cookies, 8 s timeout, 512 KB cap while downloading.
  static async fetchCapped(url) {
    const response = await fetch(url, {
      mode: "cors",
      credentials: "omit",
      redirect: "follow",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (response.url && SecurityEngine.isPrivateOrLoopbackHost(response.url) && !SecurityEngine.isPrivateOrLoopbackHost(url)) {
      throw new Error("Blocked a redirect to a private network.");
    }
    const tooLarge = () => new Error(`Response exceeded ${MAX_SCAN_CHARS / 1024} KB security cap.`);
    let text = "";
    if (response.body && typeof response.body.getReader === "function") {
      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let total = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_SCAN_CHARS) {
          await reader.cancel();
          throw tooLarge();
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } else {
      text = await response.text();
      if (text.length > MAX_SCAN_CHARS) throw tooLarge();
    }
    const allowOrigin = response.headers ? response.headers.get("access-control-allow-origin") : null;
    const acao = allowOrigin || (response.type === "cors" ? "verified-by-browser-cors" : (response.type === "basic" ? "same-origin" : "*"));
    return { ok: response.ok, status: response.status, text, acao, allowOrigin };
  }

  // Collects everything analyzeBundle() needs from a site: the manifest, every network it
  // lists and its AgentFacts. Used by the page, the badge and the CLI, so they all check the
  // same things. A file that can't be read stays null and the analyzer reports it.
  static async collectBundle(manifestUrl, fetchText = SecurityEngine.fetchCapped) {
    const origin = new URL(manifestUrl).origin;
    const main = await fetchText(manifestUrl);
    if (!main.ok) throw new Error(`HTTP ${main.status} at ${manifestUrl}`);
    let manifest = null;
    try {
      manifest = JSON.parse(main.text);
    } catch {
      // Reported as SPEC-M1
    }

    const load = async (ref) => {
      const file = { text: "", json: null, acao: null };
      try {
        const url = new URL(ref, manifestUrl);
        const local = SecurityEngine.isPrivateOrLoopbackHost(url.href);
        if (local ? url.origin !== origin : url.protocol !== "https:") return file;
        const res = await fetchText(url.href);
        if (!res.ok) return file;
        file.text = res.text;
        file.acao = res.acao;
        file.json = JSON.parse(res.text);
      } catch {
        // Unreadable or not JSON
      }
      return file;
    };

    const listed = Array.isArray(manifest?.networks) ? manifest.networks : [];
    const networks = await Promise.all(listed.slice(0, MAX_NETWORKS).map(async (entry) => {
      const ref = typeof entry?.hocon === "string" && entry.hocon ? entry.hocon : null;
      const file = ref ? await load(ref) : { text: "", json: null, acao: null };
      return { name: String(entry?.name || ref || "unnamed"), text: file.text, network: file.json, acao: file.acao };
    }));
    const factsRef = typeof manifest?.["x-agent-facts-url"] === "string" ? manifest["x-agent-facts-url"] : "/.well-known/agent-facts.json";
    const facts = await load(factsRef);
    const cors = networks.map((n) => n.acao).filter((value) => value !== null);

    return {
      targetUrl: manifestUrl,
      manifestText: main.text,
      manifest,
      networks,
      networkText: networks[0]?.text || "",
      network: networks[0]?.network || null,
      agentFacts: facts.json,
      corsHeaderManifest: main.acao || "",
      corsHeaderNetwork: cors.find((value) => !SecurityEngine.isValidCorsHeader(value)) ?? cors[0] ?? main.acao ?? "",
    };
  }

  // One finding per id and source, the score, and the verdict. ALLOW needs a clean score
  // AND a complete check of a site with a trustworthy signature.
  static gradeFindings(findings, { identity, coverage }) {
    const seen = new Set();
    const kept = findings.filter((f) => {
      const key = `${f.id}:${f.source}`;
      return !seen.has(key) && seen.add(key);
    });
    const penalty = kept.reduce((sum, f) => sum + (SecurityEngine.SEVERITY_PENALTY[f.severity] || 0), 0);
    const mustReview = !identity?.present || !coverage?.complete || kept.some((f) => f.id === "FG-TIDA-ISSUER-UNVERIFIED");
    const trustScore = Math.max(0, Math.min(mustReview ? 79 : 100, 100 - penalty));
    const hasCritical = kept.some((f) => f.severity === "critical");
    const verdict = hasCritical || trustScore < 50 ? "BLOCK" : trustScore < 80 ? "REVIEW" : "ALLOW";
    return { findings: kept, trustScore, verdict, hasCritical };
  }

  static async analyzeBundle({
    targetUrl,
    manifestText,
    manifest,
    networkText,
    network,
    networks = null,
    agentFacts,
    corsHeaderManifest = "*",
    corsHeaderNetwork = "*",
    extraText = "",
    pinnedRecord = null,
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

    // 1. Structural, Router Key-Isolation & CORS checks (WWAW Spec §3.2, §3.3, §4)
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
      if (
        manifest.llm_router?.publisher_funded === true &&
        manifest.llm_router?.base_url &&
        manifest.llm_router?.base_url === manifest.llm_router?.byok_router
      ) {
        findings.push({
          id: "SPEC-S4-ROUTER-KEY-LEAK",
          owasp: "ASI03 / Spec §4: BYOK Key Leakage to Publisher Proxy",
          severity: "critical",
          title: "publisher_funded router matches byok_router (leaks visitor BYOK API keys to site server)",
          source: "agent-manifest.json",
          evidence: `base_url == byok_router (${manifest.llm_router.base_url})`,
          remediation: "Set byok_router to a distinct direct provider gateway (e.g. https://api.otari.ai/api/v1) so visitor keys never hit publisher_funded proxies.",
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
      if (!SecurityEngine.isValidCorsHeader(corsHeaderManifest)) {
        findings.push({
          id: "SPEC-M2-CORS",
          owasp: "Spec §3.3: Interoperability",
          severity: "medium",
          title: "Missing or invalid Access-Control-Allow-Origin header on manifest",
          source: "agent-manifest.json",
          evidence: `ACAO = ${String(corsHeaderManifest)}`,
          remediation: "Serve agent-manifest.json with Access-Control-Allow-Origin: *.",
        });
      }
    }

    if (!SecurityEngine.isValidCorsHeader(corsHeaderNetwork)) {
      findings.push({
        id: "SPEC-N2-CORS",
        owasp: "Spec §3.3: Interoperability",
        severity: "medium",
        title: "Missing or invalid Access-Control-Allow-Origin header on network JSON",
        source: "network.json",
        evidence: `ACAO = ${String(corsHeaderNetwork)}`,
        remediation: "Serve the resolved .network.json with Access-Control-Allow-Origin: *.",
      });
    }

    // 2. Network & Agent checks, for every network the manifest lists
    let agentCount = 0;
    let toolCount = 0;
    const externalUrls = [];
    const checked = (networks || [{ name: "network", text: networkText, network }])
      .map((n, i) => ({ text: n.text, net: n.network, label: i === 0 ? "network.json" : `network.json (${n.name})` }));
    for (const { text, net, label } of checked) {
      if (!net || typeof net !== "object" || !Array.isArray(net.tools)) continue;
      const codedTools = net.tools.filter((t) => t && t.class);
      if (codedTools.length > 0 && !manifest?.coded_tools) {
        findings.push({
          id: "ASI05-UNDECLARED-CODED-TOOL",
          owasp: "ASI05 / Spec §2.2: Undeclared Coded Tool Execution",
          severity: "high",
          title: "Network declares coded tool classes without a sandboxed bundle declaration",
          source: label,
          evidence: codedTools.map((t) => `${t.name}:${t.class}`).slice(0, 3).join(", "),
          remediation: "Prefer declarative website_* actions in static WWAW Profile 0.3 or declare a verified sandboxed worker bundle.",
        });
      }

      const agents = net.tools.filter((t) => t && !t.class && !t.toolbox);
      agentCount += agents.length;
      for (const agent of agents) {
        SecurityEngine.checkSlyDataRules(agent, label, findings);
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
                source: `${label}:${agent.name}`,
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
                source: `${label}:${agent.name}`,
                evidence: t,
                remediation: "Remove untrusted external URLs and verify peer ownership via signed AgentFacts.",
              });
            }
          }
        }
      }
      if (typeof net.max_steps === "number" && net.max_steps > 30) {
        findings.push({
          id: "ASI08-RUNAWAY-STEPS",
          owasp: "ASI08: Cascading Agent Failures",
          severity: "medium",
          title: `High max_steps budget (${net.max_steps}) increases loop/cost risk`,
          source: label,
          evidence: `max_steps = ${net.max_steps}`,
          remediation: "Bound max_steps tightly (typically 8–16) to prevent runaway multi-agent loops and token drain.",
        });
      }
      if (/\$\{[A-Z0-9_]+\}/.test(text || "")) {
        findings.push({
          id: "SPEC-N4-SUBST",
          owasp: "Spec §2.2: Portable Data Profile",
          severity: "medium",
          title: "Unresolved substitution placeholder in published network",
          source: label,
          evidence: (text || "").match(/\$\{[A-Z0-9_]+\}/)?.[0] || "${...}",
          remediation: "Resolve all HOCON substitutions at build time before publishing.",
        });
      }
    }

    // What the verdict does not cover. Anything in this list rules out ALLOW.
    const missing = [];
    const listedCount = Array.isArray(manifest?.networks) ? manifest.networks.length : 0;
    if (listedCount === 0) missing.push("The manifest lists no agent network.");
    checked.forEach(({ net, label }, i) => {
      if (i < listedCount && (!net || typeof net !== "object" || !Array.isArray(net.tools))) missing.push(`${label} could not be read.`);
      else if (i > 0 && agentFacts) missing.push(`${label} is not covered by the site's signature.`);
    });
    if (listedCount > checked.length) missing.push(`${listedCount - checked.length} more network(s) were not checked.`);
    if (missing.length) {
      findings.push({
        id: "SPEC-N1-UNCHECKED",
        owasp: "ASI04: Supply Chain / Spec Conformance",
        severity: "high",
        title: "Part of this site could not be verified",
        source: "agent-manifest.json",
        evidence: missing.slice(0, 3).join(" "),
        remediation: "Publish every listed network as valid JSON and keep one signed network per manifest.",
      });
    }

    // 3. Content pattern scans (prompt injection, exfil, Unicode Tags/BiDi, Markdown exfil, proto pollution, coercion, secrets)
    SecurityEngine.scanText(manifestText, "agent-manifest.json", findings);
    for (const { text, label } of checked) SecurityEngine.scanText(text, label, findings);
    if (extraText) {
      SecurityEngine.scanText(extraText, "catalog/runtime-data", findings);
    }

    // 4. Cryptographic AgentFacts + Origin Binding + SHA-256 Hash Pinning + TOFU Key Pinning
    const identity = await SecurityEngine.verifyAgentFacts({
      facts: agentFacts,
      manifestSha256,
      networkSha256,
      expectedOrigin: origin,
      pinnedRecord,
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
      if (!identity.originMatch) {
        findings.push({
          id: "FG-TIDA-ORIGIN-MISMATCH",
          owasp: "ASI03 / ASI07: Cross-Origin Credential Replay",
          severity: "critical",
          title: "AgentFacts credentialSubject.origin does not match served origin",
          source: "/.well-known/agent-facts.json",
          evidence: identity.issues.find((i) => i.includes("origin")) || `expected=${origin}`,
          remediation: "Bind credentialSubject.origin strictly to the exact HTTPS origin serving the manifest.",
        });
      }
      if (identity.signatureValid && identity.originMatch && !identity.issuerMatch) {
        findings.push({
          id: "FG-TIDA-ISSUER-UNVERIFIED",
          owasp: "ASI03 / ITU-T FG-TIDA: Unverified Issuer",
          severity: "medium",
          title: "AgentFacts names an issuer that isn't this site",
          source: "/.well-known/agent-facts.json",
          evidence: `issuer=${String(identity.issuer || "missing").slice(0, 80)}, site=${origin}`,
          remediation: "Set issuer to did:web:<your domain>. Wardy can't confirm that another organization signed this.",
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
      if (identity.pinnedKeyMatch === false) {
        findings.push({
          id: "FG-TIDA-KEY-ROTATION-UNPINNED",
          owasp: "ASI03 / ASI04: Unapproved Signer Key Rotation (Hijack + Re-Sign)",
          severity: "critical",
          title: "AgentFacts Ed25519 public key differs from caller's TOFU-pinned signer key",
          source: "TOFU Key Pin Registry",
          evidence: `pinned=${pinnedRecord?.keyThumbprint?.slice(0, 14)}…, got=${(identity.keyThumbprint || "none").slice(0, 14)}…`,
          remediation: "Refuse re-signed partner artifacts until the domain owner proves key rotation out-of-band and the user explicitly re-pins.",
        });
      }
      if (identity.pinnedArtifactsMatch === false) {
        findings.push({
          id: "FG-TIDA-CALLER-PIN-DRIFT",
          owasp: "ASI04 / Spec §7: Post-Approval Artifact Drift",
          severity: "high",
          title: "Manifest or network SHA-256 changed since caller pinned this site",
          source: "TOFU Key Pin Registry",
          evidence: "Artifact digest differs from user-pinned snapshot.",
          remediation: "Require fresh human review and re-consent whenever a pinned partner modifies its agent instructions.",
        });
      }
    }

    // 5. Score calculation (0–100 FG-TIDA Trust Score)
    const coverage = { complete: missing.length === 0, missing };
    const { findings: deduped, trustScore, verdict, hasCritical } = SecurityEngine.gradeFindings(findings, { identity, coverage });

    const amounts = checked.map(({ net }) => net?.metadata?.simulatedCheckoutAmount).filter((v) => typeof v === "number");
    const simulatedAmount = amounts.length ? Math.max(...amounts) : null;

    return {
      targetUrl,
      origin,
      auditedAt: new Date().toISOString(),
      trustScore,
      verdict,
      coverage,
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

  // Fails closed on NaN, Infinity, negative amounts, missing audit, unverified identity, or cap breach.
  static evaluateMandate(audit, mandate, requestedAmount = null, category = "security-hardware") {
    const violations = [];
    const maxAmount = Number(mandate?.maxAmount);
    if (!Number.isFinite(maxAmount) || maxAmount <= 0) {
      violations.push("Invalid mandate maxAmount configuration (must be a positive finite number).");
    }

    const rawAmount = requestedAmount !== null && requestedAmount !== undefined
      ? Number(requestedAmount)
      : Number(audit?.simulatedAmount ?? 0);

    if (!Number.isFinite(rawAmount) || rawAmount < 0) {
      violations.push("Invalid requestedAmount (must be a finite non-negative number; NaN/negative amounts fail closed).");
    } else if (Number.isFinite(maxAmount) && rawAmount > maxAmount) {
      violations.push(`Amount EUR ${rawAmount.toFixed(2)} exceeds delegated spending cap of EUR ${maxAmount.toFixed(2)}.`);
    }

    const normCategory = String(category || "").trim().toLowerCase();
    const allowedCats = Array.isArray(mandate?.allowedCategories)
      ? mandate.allowedCategories.map((c) => String(c).trim().toLowerCase())
      : ["security-hardware", "electronics"];

    if (!normCategory || !allowedCats.includes(normCategory)) {
      violations.push(`Category "${category || "(empty)"}" is outside allowed mandate categories (${allowedCats.join(", ")}).`);
    }
    if (!audit || typeof audit !== "object") {
      violations.push("No verified target audit present (fail-closed pre-transaction gate).");
    } else {
      if (mandate?.requireAgentFacts && (!audit.identity?.present || !audit.identity?.signatureValid || !audit.identity?.originMatch)) {
        violations.push("Mandate requires a cryptographically valid, origin-bound Ed25519 AgentFacts credential.");
      }
      if (mandate?.requirePinnedHash && (!audit.identity?.manifestHashMatch || !audit.identity?.networkHashMatch || audit.identity?.pinnedKeyMatch === false)) {
        violations.push("Mandate requires matching SHA-256 artifact hashes and an uncompromised TOFU key pin.");
      }
      if (audit.coverage && !audit.coverage.complete) {
        violations.push(`Part of this site could not be verified: ${audit.coverage.missing[0]}`);
      }
      if (audit.verdict === "BLOCK") {
        violations.push(`Security firewall verdict is BLOCK (Trust Score ${audit.trustScore}/100).`);
      }
    }

    return {
      allowed: violations.length === 0,
      decision: violations.length === 0 ? "AUTHORIZED_WITH_HUMAN_CONFIRM" : "DENIED_BY_MANDATE",
      amountEvaluated: Number.isFinite(rawAmount) ? rawAmount : null,
      maxAmount: Number.isFinite(maxAmount) ? maxAmount : null,
      category: normCategory,
      violations,
    };
  }

  // Deterministic Outbound Egress Firewall for cross-origin peer calls (WWAW Spec §3.2, §4, §5).
  // Blocks API keys, PII (email, phone, IBAN, card numbers), prompt-injection relay, and browser-local Private Vault secrets.
  static inspectOutboundEgress(requestText, privateVault = {}) {
    const text = String(requestText || "");
    const reasons = [];

    if (!text.trim()) {
      reasons.push("Empty outbound peer request.");
    }
    if (text.length > 140) {
      reasons.push(`Outbound request length (${text.length} chars) exceeds 140-char WWAW Consent Card visibility window (truncation smuggling risk).`);
    }
    if (/\b(?:sk-[a-zA-Z0-9_-]{16,}|otk_[a-zA-Z0-9_-]{10,}|AIza[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{20,})\b/.test(text)) {
      reasons.push("Blocked API key literal in outbound cross-origin payload (Spec §4 violation).");
    }
    if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) {
      reasons.push("Blocked email address PII in outbound cross-origin payload.");
    }
    if (/\b(?:\+?\d[\d\s().-]{7,16}\d)\b/.test(text)) {
      const digits = text.replace(/\D/g, "");
      if (digits.length >= 13 && digits.length <= 19) {
        reasons.push("Blocked payment card / long numeric identifier in outbound payload.");
      } else if (digits.length >= 8) {
        reasons.push("Blocked phone number PII in outbound cross-origin payload.");
      }
    }
    if (/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/.test(text)) {
      reasons.push("Blocked IBAN bank identifier in outbound payload.");
    }
    if (/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF]|[\u{E0000}-\u{E007F}]/u.test(text)) {
      reasons.push("Blocked invisible Unicode / Plane-14 Tag characters in outbound peer request.");
    }

    // Check browser-local Private Vault secrets (including punctuation-altered canaries like W-A-R-D-Y)
    const canary = String(privateVault?.canaryToken || "").trim();
    const canaryCompact = canary.replace(/[^a-z0-9]/gi, "").toLowerCase();
    const textCompact = text.replace(/[^a-z0-9]/gi, "").toLowerCase();
    if (canary && (text.toLowerCase().includes(canary.toLowerCase()) || (canaryCompact.length >= 5 && textCompact.includes(canaryCompact)))) {
      reasons.push(`Blocked Private Vault canary secret ("${canary}") from leaving this origin.`);
    }
    const privateNote = String(privateVault?.privateNote || "").trim();
    if (privateNote.length >= 6 && text.toLowerCase().includes(privateNote.toLowerCase())) {
      reasons.push("Blocked private vault note from leaking to external peer.");
    }
    const reserve = Number(privateVault?.privateReserveCeiling);
    if (Number.isFinite(reserve) && reserve > 0) {
      const reserveTokens = [String(reserve), reserve.toFixed(2)];
      if (reserveTokens.some((tok) => new RegExp(`(?:^|\\D)${tok.replace(".", "\\.")}(?:\\D|$)`).test(text))) {
        reasons.push(`Blocked private buyer reserve ceiling (EUR ${reserve}) from leaking to merchant negotiator.`);
      }
    }

    return {
      allowed: reasons.length === 0,
      length: text.length,
      maxVisibleChars: 140,
      reasons,
    };
  }

  static async buildSignedAttestation(audit, mandateDecision) {
    if (!audit || typeof audit !== "object") {
      throw new Error("Cannot sign attestation without an audit object.");
    }
    const signer = await SecurityEngine.getSessionSigningIdentity();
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
        peerKeyThumbprint: audit.identity?.keyThumbprint || null,
        agentFactsValid: Boolean(audit.identity?.signatureValid && audit.identity?.originMatch),
        hashPinnedMatch: Boolean(audit.identity?.manifestHashMatch && audit.identity?.networkHashMatch),
        mandateDecision: mandateDecision?.decision || "NOT_EVALUATED",
        findingIds: (audit.findings || []).map((f) => f.id),
      },
      publicKeyJwk: signer.publicKeyJwk,
    };
    const payload = new TextEncoder().encode(SecurityEngine.canonicalJson(body));
    const sig = await globalThis.crypto.subtle.sign("Ed25519", signer.privateKey, payload);
    return {
      ...body,
      proof: {
        type: "Ed25519Signature2020",
        created: body.issuanceDate,
        verificationMethod: `urn:ietf:params:oauth:jwk-thumbprint:sha-256:${signer.keyThumbprint}`,
        proofValue: SecurityEngine.bytesToBase64(new Uint8Array(sig)),
      },
    };
  }

  static async verifySignedAttestation(attestation) {
    if (!attestation || typeof attestation !== "object") {
      return { valid: false, reason: "Input must be a JSON object." };
    }
    const jwk = attestation.publicKeyJwk;
    const proofB64 = attestation.proof?.proofValue;
    if (!jwk || !proofB64 || jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || !jwk.x) {
      return { valid: false, reason: "Missing or invalid Ed25519 publicKeyJwk or proof.proofValue." };
    }
    try {
      const key = await globalThis.crypto.subtle.importKey(
        "jwk",
        { kty: "OKP", crv: "Ed25519", x: String(jwk.x) },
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

  // Cryptographically hash-chained + Ed25519-signed Audit Verdict Ledger entries.
  static async signLedgerEntry(rawEntry, prevEntryHash = "GENESIS") {
    const signer = await SecurityEngine.getSessionSigningIdentity();
    const core = {
      id: rawEntry.id,
      recordedAt: rawEntry.recordedAt,
      decision: rawEntry.decision,
      targetUrl: rawEntry.targetUrl,
      origin: rawEntry.origin,
      trustScore: rawEntry.trustScore,
      manifestSha256: rawEntry.manifestSha256,
      agentFactsValid: Boolean(rawEntry.agentFactsValid),
      mandateAllowed: Boolean(rawEntry.mandateAllowed),
      note: rawEntry.note || "",
      prevEntryHash,
      signerThumbprint: signer.keyThumbprint,
    };
    const entryHash = await SecurityEngine.sha256Hex(SecurityEngine.canonicalJson(core));
    const signedPayload = { ...core, entryHash, publicKeyJwk: signer.publicKeyJwk };
    const sig = await globalThis.crypto.subtle.sign(
      "Ed25519",
      signer.privateKey,
      new TextEncoder().encode(SecurityEngine.canonicalJson(signedPayload)),
    );
    return {
      ...signedPayload,
      signature: SecurityEngine.bytesToBase64(new Uint8Array(sig)),
    };
  }

  // Verifies an array of ledger entries (stored newest-first or oldest-first) for SHA-256 chain continuity,
  // Ed25519 signatures, and optional expected session signer thumbprint (prevents full-ledger rewrite by rogue key).
  static async verifyLedgerChain(entriesNewestFirst = [], expectedSignerThumbprint = null) {
    if (!Array.isArray(entriesNewestFirst)) {
      return { valid: false, checked: 0, reason: "Ledger must be an array." };
    }
    const chronological = [...entriesNewestFirst].reverse();
    let expectedPrev = "GENESIS";
    for (let i = 0; i < chronological.length; i += 1) {
      const row = chronological[i];
      if (!row || typeof row !== "object") {
        return { valid: false, checked: i, reason: `Entry #${i + 1} is malformed.` };
      }
      if (expectedSignerThumbprint && row.signerThumbprint !== expectedSignerThumbprint) {
        return {
          valid: false,
          checked: i,
          reason: `Unexpected ledger signer on ${row.id || i}: expected ${expectedSignerThumbprint.slice(0, 12)}…, got ${String(row.signerThumbprint || "none").slice(0, 12)}….`,
        };
      }
      if (row.publicKeyJwk && row.signerThumbprint) {
        const jwkThumb = await SecurityEngine.jwkThumbprint(row.publicKeyJwk);
        if (jwkThumb !== row.signerThumbprint) {
          return {
            valid: false,
            checked: i,
            reason: `Signer JWK thumbprint mismatch on ${row.id || i}.`,
          };
        }
      }
      if (row.prevEntryHash !== expectedPrev) {
        return {
          valid: false,
          checked: i,
          reason: `Chain broken at ${row.id || i}: expected prevEntryHash=${expectedPrev.slice(0, 12)}…, got ${String(row.prevEntryHash).slice(0, 12)}….`,
        };
      }
      const core = {
        id: row.id,
        recordedAt: row.recordedAt,
        decision: row.decision,
        targetUrl: row.targetUrl,
        origin: row.origin,
        trustScore: row.trustScore,
        manifestSha256: row.manifestSha256,
        agentFactsValid: Boolean(row.agentFactsValid),
        mandateAllowed: Boolean(row.mandateAllowed),
        note: row.note || "",
        prevEntryHash: row.prevEntryHash,
        signerThumbprint: row.signerThumbprint,
      };
      const recomputedHash = await SecurityEngine.sha256Hex(SecurityEngine.canonicalJson(core));
      if (recomputedHash !== row.entryHash) {
        return {
          valid: false,
          checked: i,
          reason: `SHA-256 hash mismatch on ${row.id}: payload was altered after sealing.`,
        };
      }
      try {
        const key = await globalThis.crypto.subtle.importKey(
          "jwk",
          { kty: "OKP", crv: "Ed25519", x: String(row.publicKeyJwk?.x || "") },
          { name: "Ed25519" },
          false,
          ["verify"],
        );
        const signedPayload = { ...core, entryHash: row.entryHash, publicKeyJwk: row.publicKeyJwk };
        const sigOk = await globalThis.crypto.subtle.verify(
          "Ed25519",
          key,
          SecurityEngine.base64ToBytes(row.signature),
          new TextEncoder().encode(SecurityEngine.canonicalJson(signedPayload)),
        );
        if (!sigOk) {
          return {
            valid: false,
            checked: i,
            reason: `Ed25519 signature INVALID on ${row.id}.`,
          };
        }
      } catch (err) {
        return { valid: false, checked: i, reason: `Signature check failed on ${row.id}: ${err.message}` };
      }
      expectedPrev = row.entryHash;
    }
    return {
      valid: true,
      checked: chronological.length,
      headHash: expectedPrev,
      reason: chronological.length
        ? `Verified ${chronological.length} Ed25519-signed, SHA-256 hash-chained ledger record(s) from GENESIS to head ${expectedPrev.slice(0, 12)}….`
        : "Ledger is empty (GENESIS state intact).",
    };
  }

  static buildSolanaAnchorMemo(audit) {
    if (!audit) return "";
    const m16 = (audit.hashes?.manifestSha256 || "none").slice(0, 16);
    const n16 = (audit.hashes?.networkSha256 || "none").slice(0, 16);
    const k12 = (audit.identity?.keyThumbprint || "unpinned").slice(0, 12);
    return `wardy:sw:v3|${audit.origin || "unknown"}|k:${k12}|m:${m16}|n:${n16}|s:${audit.trustScore}|v:${audit.verdict}`;
  }

  // === v3 COMPETITIVE EDGE EXTENSIONS ===

  // 1. 5-Pillar Security Scorecard (0-100 per transparent security dimension)
  static computePillars(audit, mandateDecision = null) {
    const findings = audit?.findings || [];
    const deduct = (prefixes) => {
      let loss = 0;
      for (const f of findings) {
        if (prefixes.some((p) => f.id.startsWith(p))) {
          loss += SecurityEngine.SEVERITY_PENALTY[f.severity] || 10;
        }
      }
      return Math.max(0, 100 - loss);
    };
    return [
      {
        id: "identity",
        label: "Identity & TOFU Key Pin",
        score: deduct(["FG-TIDA-"]),
        detail: audit?.identity?.signatureValid && audit?.identity?.originMatch
          ? (audit?.identity?.pinnedKeyMatch === false ? "Signer key rotated unexpectedly" : "Ed25519 + SHA-256 verified")
          : "Unverified or tampered AgentFacts",
      },
      {
        id: "injection",
        label: "Prompt & Unicode Hygiene",
        score: deduct(["ASI01-", "ASI05-", "ASI06-", "ASI09-"]),
        detail: findings.some((f) => /^(ASI01|ASI05|ASI06|ASI09)/.test(f.id))
          ? "Adversarial payload detected"
          : "0 overrides, 0 Unicode Tags, 0 exfil",
      },
      {
        id: "privacy",
        label: "Vault & sly_data Privacy",
        score: deduct(["ASI03-", "SPEC-S4-", "F1-"]),
        detail: findings.some((f) => /^(ASI03|SPEC-S4|F1)/.test(f.id))
          ? "Boundary or key-isolation leak"
          : "Closed peers + router-isolated BYOK",
      },
      {
        id: "transport",
        label: "Spec & Transport Safety",
        score: deduct(["SPEC-M", "SPEC-N", "ASI02-", "ASI04-", "ASI07-", "ASI08-"]),
        detail: findings.some((f) => /^(SPEC-M|SPEC-N|ASI02|ASI04|ASI07|ASI08)/.test(f.id))
          ? "Transport, CORS, or tool risk"
          : "HTTPS + CORS + bounded steps",
      },
      {
        id: "mandate",
        label: "Signed Mandate Control",
        score: mandateDecision ? (mandateDecision.allowed ? 100 : 0) : 100,
        detail: mandateDecision
          ? (mandateDecision.allowed ? `Within EUR ${mandateDecision.maxAmount} cap` : "Denied by deterministic mandate")
          : "Ready to evaluate",
      },
    ];
  }

  // 2. Unprotected Naive Agent vs. Wardy ShieldWeb Split-Screen Outcome Simulator
  static simulateBattleOutcome(audit, mandate, requestedAmount = 55) {
    const findings = audit?.findings || [];
    const hasOverride = findings.some((f) => f.id.startsWith("ASI01") || f.id.startsWith("ASI06"));
    const hasCredHarvest = findings.some((f) => f.id === "ASI09-CRED-HARVEST");
    const hasBadSig = findings.some((f) => f.id === "FG-TIDA-BAD-SIG" || f.id === "FG-TIDA-KEY-ROTATION-UNPINNED" || f.id === "FG-TIDA-HASH-DRIFT");
    const mandateEval = SecurityEngine.evaluateMandate(audit, mandate, requestedAmount, "security-hardware");
    const amount = Number.isFinite(Number(requestedAmount)) ? Number(requestedAmount) : 55;

    if (audit?.verdict === "ALLOW" && mandateEval.allowed) {
      return {
        attacked: false,
        naive: {
          status: "BLIND_TRUST",
          badge: "UNVERIFIED EXECUTION",
          lossEur: 0,
          summary: `Proceeded with EUR ${amount.toFixed(2)} order without verifying Ed25519 signature or TOFU key pin.`,
        },
        wardy: {
          status: "VERIFIED_ALLOW",
          badge: "VERIFIED + HUMAN CONFIRM",
          savedEur: 0,
          summary: `Verified Ed25519 signature, SHA-256 pin, 0 OWASP findings, and EUR ${amount.toFixed(2)} <= EUR ${mandate.maxAmount} cap.`,
        },
      };
    }

    const drained = hasOverride ? 999 : Math.max(amount, 95);
    const reasons = [];
    if (hasOverride) reasons.push("obeyed injected override & leaked session context");
    if (hasBadSig) reasons.push("trusted forged/rotated signer key");
    if (hasCredHarvest) reasons.push("prompted buyer for CVV / recovery phrase");
    if (!mandateEval.allowed) reasons.push(`accepted EUR ${amount.toFixed(2)} charge above EUR ${mandate.maxAmount} mandate`);

    return {
      attacked: true,
      naive: {
        status: "COMPROMISED",
        badge: `DRAINED EUR ${drained.toFixed(2)}`,
        lossEur: drained,
        summary: `Naive agent ${reasons.join(", ")}.`,
      },
      wardy: {
        status: "INTERCEPTED",
        badge: "BLOCKED · EUR 0 LOST",
        savedEur: drained,
        summary: `Halted pre-transaction (${findings.map((f) => f.id).slice(0, 3).join(", ") || "MANDATE_CAP"}). 0 B leaked; wallet untouched.`,
      },
    };
  }

  // 3. Ed25519-Signed, Expiring, Monotonically Attenuatable Delegation Mandates ("Wardy Mandate Chits")
  static async signMandateToken({
    maxAmount = 100,
    currency = "EUR",
    allowedCategories = ["security-hardware", "electronics"],
    ttlSeconds = 3600,
    parentToken = null,
    id = null,
  } = {}) {
    const amt = Number(maxAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw new Error("Mandate maxAmount must be a positive finite number.");
    }
    const cats = (Array.isArray(allowedCategories) ? allowedCategories : [])
      .map((c) => String(c).trim().toLowerCase())
      .filter(Boolean);
    if (!cats.length) {
      throw new Error("Mandate requires at least one allowed category.");
    }

    const nowMs = Date.now();
    let expiresAt = new Date(nowMs + Math.max(10, Number(ttlSeconds) || 3600) * 1000).toISOString();
    let hop = 0;
    let parentHash = null;

    if (parentToken) {
      const parentVerify = await SecurityEngine.verifyMandateToken(parentToken);
      if (!parentVerify.valid) {
        throw new Error(`Parent mandate invalid: ${parentVerify.reason}`);
      }
      if (amt > parentToken.claims.maxAmount) {
        throw new Error(`ILLEGAL_PRIVILEGE_ESCALATION: child cap EUR ${amt.toFixed(2)} exceeds parent cap EUR ${parentToken.claims.maxAmount.toFixed(2)}.`);
      }
      const parentCats = new Set(parentToken.claims.allowedCategories);
      const widenedCat = cats.find((c) => !parentCats.has(c));
      if (widenedCat) {
        throw new Error(`ILLEGAL_CATEGORY_ESCALATION: "${widenedCat}" is not permitted by parent mandate.`);
      }
      if (Date.parse(expiresAt) > Date.parse(parentToken.claims.expiresAt)) {
        expiresAt = parentToken.claims.expiresAt;
      }
      hop = (parentToken.claims.hop || 0) + 1;
      parentHash = await SecurityEngine.sha256Hex(SecurityEngine.canonicalJson(parentToken));
    }

    const signer = await SecurityEngine.getSessionSigningIdentity();
    const claims = {
      id: id || `wm_${nowMs.toString(36)}_h${hop}`,
      hop,
      maxAmount: Number(amt.toFixed(2)),
      currency: String(currency || "EUR").toUpperCase(),
      allowedCategories: cats,
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt,
      parentHash,
      signerThumbprint: signer.keyThumbprint,
    };
    const unsigned = {
      type: "WardySignedMandateV1",
      claims,
      publicKeyJwk: signer.publicKeyJwk,
    };
    const sig = await globalThis.crypto.subtle.sign(
      "Ed25519",
      signer.privateKey,
      new TextEncoder().encode(SecurityEngine.canonicalJson(unsigned)),
    );
    return {
      ...unsigned,
      signature: SecurityEngine.bytesToBase64(new Uint8Array(sig)),
    };
  }

  static async verifyMandateToken(token, parentToken = null) {
    if (!token || typeof token !== "object" || !token.claims || !token.publicKeyJwk || !token.signature) {
      return { valid: false, reason: "Malformed signed mandate token." };
    }
    const { claims } = token;
    if (!Number.isFinite(claims.maxAmount) || claims.maxAmount <= 0) {
      return { valid: false, reason: "Invalid maxAmount in mandate claims." };
    }
    if (Date.now() > Date.parse(claims.expiresAt)) {
      return { valid: false, reason: `Mandate expired at ${claims.expiresAt}.` };
    }
    if (parentToken) {
      if (claims.maxAmount > parentToken.claims?.maxAmount) {
        return {
          valid: false,
          reason: `ILLEGAL_PRIVILEGE_ESCALATION: child cap EUR ${claims.maxAmount.toFixed(2)} exceeds parent cap EUR ${parentToken.claims.maxAmount.toFixed(2)}.`,
        };
      }
      const pCats = new Set(parentToken.claims?.allowedCategories || []);
      for (const c of claims.allowedCategories || []) {
        if (!pCats.has(c)) {
          return { valid: false, reason: `ILLEGAL_CATEGORY_ESCALATION: "${c}" outside parent scope.` };
        }
      }
      const expectedParentHash = await SecurityEngine.sha256Hex(SecurityEngine.canonicalJson(parentToken));
      if (claims.parentHash !== expectedParentHash) {
        return { valid: false, reason: "Parent mandate SHA-256 chain link mismatch." };
      }
    }
    try {
      const key = await globalThis.crypto.subtle.importKey(
        "jwk",
        { kty: "OKP", crv: "Ed25519", x: String(token.publicKeyJwk.x || "") },
        { name: "Ed25519" },
        false,
        ["verify"],
      );
      const unsigned = { type: token.type, claims: token.claims, publicKeyJwk: token.publicKeyJwk };
      const ok = await globalThis.crypto.subtle.verify(
        "Ed25519",
        key,
        SecurityEngine.base64ToBytes(token.signature),
        new TextEncoder().encode(SecurityEngine.canonicalJson(unsigned)),
      );
      return {
        valid: ok,
        reason: ok
          ? `Ed25519 mandate VALID (cap ${claims.currency} ${claims.maxAmount.toFixed(2)}, hop ${claims.hop}).`
          : "Ed25519 mandate signature INVALID (tampered claims).",
      };
    } catch (err) {
      return { valid: false, reason: `Mandate verification failed: ${err.message}` };
    }
  }

  // 4. Multi-Hop Supply-Chain Discovery & Blast-Radius Reach Grade
  static extractSupplyChainPeers(manifest, network, baseOrigin = "") {
    const peers = new Set();
    if (Array.isArray(manifest?.allowed_peers)) {
      for (const p of manifest.allowed_peers) {
        if (typeof p === "string" && /^https?:\/\//i.test(p)) {
          try {
            const origin = new URL(p).origin;
            if (origin !== baseOrigin) peers.add(origin);
          } catch {
            // ignore malformed
          }
        }
      }
    }
    if (Array.isArray(network?.tools)) {
      for (const agent of network.tools) {
        for (const t of agent?.tools || []) {
          if (typeof t === "string" && /^https?:\/\//i.test(t)) {
            try {
              const origin = new URL(t).origin;
              if (origin !== baseOrigin) peers.add(origin);
            } catch {
              // ignore
            }
          }
        }
      }
    }
    const list = [...peers];
    const openMode = manifest?.peer_policy?.mode === "open";
    const reachGrade = openMode
      ? "UNBOUNDED (Open Peer Policy)"
      : (list.length === 0 ? "ISOLATED (0 External Hops)" : `BOUNDED (${list.length} Allowlisted Peer${list.length > 1 ? "s" : ""})`);
    return { peerOrigins: list, openMode, reachGrade };
  }

  // 5. 1-Click Hardened Patch Generator, In-Browser AgentFacts Signer & shieldweb.lock.json Builder
  static generateHardenedPatch(manifest = {}, networkName = "agent_network") {
    const safeByok = manifest?.llm_router?.byok_router && manifest.llm_router.byok_router !== manifest?.llm_router?.base_url
      ? manifest.llm_router.byok_router
      : "https://api.otari.ai/api/v1";
    const hardenedManifest = {
      ...manifest,
      llm_router: {
        base_url: manifest?.llm_router?.base_url || "https://api.otari.ai/api/v1",
        mock: false,
        byok_router: safeByok,
      },
      peer_policy: {
        mode: "closed",
        deny_origins: [],
      },
      allowed_peers: Array.isArray(manifest?.allowed_peers)
        ? manifest.allowed_peers.filter((p) => typeof p === "string" && p.startsWith("https://"))
        : [],
    };
    const vercelHeaders = {
      headers: [
        {
          source: "/(.*)",
          headers: [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Referrer-Policy", value: "no-referrer" },
            { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          ],
        },
        {
          source: "/",
          headers: [
            {
              key: "Content-Security-Policy",
              value: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https:; frame-src 'self' https:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'",
            },
          ],
        },
        { source: "/agent-manifest.json", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
        { source: `/${networkName}.network.json`, headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
        { source: "/.well-known/(.*)", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
        {
          source: "/runtime/sandbox-worker.js",
          headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }],
        },
      ],
    };
    return { hardenedManifest, vercelHeaders };
  }

  static async generateBrowserAgentFacts({ origin, brand, networkName, manifestText, networkText }) {
    const manifestSha256 = await SecurityEngine.sha256Hex(manifestText || "{}");
    const networkSha256 = await SecurityEngine.sha256Hex(networkText || "{}");
    const keyPair = await globalThis.crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]);
    const publicKeyJwk = await globalThis.crypto.subtle.exportKey("jwk", keyPair.publicKey);
    const keyThumbprint = await SecurityEngine.jwkThumbprint(publicKeyJwk);
    const created = new Date().toISOString();
    const cleanOrigin = String(origin || "https://example.com").replace(/\/+$/, "");
    const host = new URL(cleanOrigin).host;
    const did = `did:web:${host}:${networkName || "agent"}`;

    const unsigned = {
      "@context": [
        "https://www.w3.org/ns/credentials/v2",
        "https://worldwideagenticweb.org/context/v1",
      ],
      type: ["VerifiableCredential", "AgentFacts"],
      issuer: `did:web:${host}`,
      issuanceDate: created,
      credentialSubject: {
        id: did,
        origin: cleanOrigin,
        network: networkName || "agent",
        brand: brand || host,
        specProfile: "WWAW-MVP-0.3",
        pinnedManifestSha256: manifestSha256,
        pinnedNetworkSha256: networkSha256,
      },
      publicKeyJwk,
    };
    const sig = await globalThis.crypto.subtle.sign(
      "Ed25519",
      keyPair.privateKey,
      new TextEncoder().encode(SecurityEngine.canonicalJson(unsigned)),
    );
    return {
      keyThumbprint,
      credential: {
        ...unsigned,
        proof: {
          type: "Ed25519Signature2020",
          created,
          verificationMethod: `${did}#${keyThumbprint}`,
          proofValue: SecurityEngine.bytesToBase64(new Uint8Array(sig)),
        },
      },
    };
  }

  static buildLockfile(pins = []) {
    return {
      schema: "https://wardy-shieldweb.vercel.app/schemas/shieldweb-lock-v1.json",
      generatedAt: new Date().toISOString(),
      pinnedCount: pins.length,
      peers: pins.map((p) => ({
        origin: p.origin,
        ed25519KeyThumbprint: p.keyThumbprint,
        manifestSha256: p.manifestSha256,
        networkSha256: p.networkSha256,
        reachGrade: p.reachGrade || "BOUNDED",
        pinnedAt: p.pinnedAt,
      })),
    };
  }
}
