// Registers Wardy ShieldWeb's operations with the official WWAW browser runtime.
import { App } from "./script.js";
import { SecurityEngine } from "./security-engine.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getShieldStateAction());
    actions.register(SiteActions.getOwaspRulesAction());
    actions.register(SiteActions.inspectArtifactTextAction());
    actions.register(SiteActions.auditAgentSiteAction());
    actions.register(SiteActions.evaluateMandateAction());
    actions.register(SiteActions.updateMandateAction());
    actions.register(SiteActions.recordTrustDecisionAction());
  }

  static getShieldStateAction() {
    return {
      name: "get_shield_state",
      description: "Read the visitor's active delegation mandate, TOFU key-pin registry count, latest audited target report (trust score, OWASP findings, SHA-256 digests, Ed25519 AgentFacts status), audit ledger with its current ledgerVersion, and the Meridian Market demo link. Private Vault fields are never exposed here. Call first in every turn that needs state.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static getOwaspRulesAction() {
    return {
      name: "get_owasp_rules",
      description: "List Wardy ShieldWeb's deterministic OWASP Agentic Top 10 (ASI01-ASI09) and WWAW Spec §4/§5/§7 security rules, severities, and remediation guidance.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({
        ruleCount: SecurityEngine.RULES.length,
        rules: SecurityEngine.RULES.map((r) => ({
          id: r.id,
          owasp: r.owasp,
          severity: r.severity,
          title: r.title,
          remediation: r.remediation,
        })),
      }),
    };
  }

  static inspectArtifactTextAction() {
    return {
      name: "inspect_artifact_text",
      description: "Deterministically scan an untrusted prompt, tool description, or JSON snippet for OWASP ASI01 prompt injection, Markdown exfiltration, Plane-14 Unicode Tag smuggling, Base64 payloads, and embedded keys.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["text"],
        properties: {
          text: {
            type: "string",
            maxLength: 16000,
            description: "Untrusted text or JSON snippet to inspect.",
          },
        },
      },
      execute: (args) => {
        const findings = [];
        SecurityEngine.scanText(String(args?.text || ""), "supplied-snippet", findings);
        // Finding 10: Return rule IDs and strictly quoted/truncated snippets to prevent indirect re-injection
        const sanitized = findings.map((f) => ({
          id: f.id,
          owasp: f.owasp,
          severity: f.severity,
          title: f.title,
          quotedExcerpt: JSON.stringify(String(f.evidence || "").replace(/[\r\n\t\u0000-\u001F\u200B-\u200F\u202A-\u202E]/g, " ").slice(0, 60)),
        }));
        return {
          clean: sanitized.length === 0,
          findingCount: sanitized.length,
          findings: sanitized,
        };
      },
    };
  }

  static auditAgentSiteAction() {
    return {
      name: "audit_agent_site",
      description: "Fetch a target WWAW website's agent-manifest.json, resolved network JSON, CORS headers, and /.well-known/agent-facts.json directly from the browser. Computes SHA-256 digests, verifies Ed25519 signatures and TOFU key pins, runs OWASP ASI01-ASI10 checks, and updates the live UI.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: {
            type: "string",
            maxLength: 500,
            description: "Target site or manifest URL (https://..., or http://localhost:... when running locally).",
          },
          requestedAmount: {
            type: "number",
            minimum: 0,
            maximum: 1000000,
            description: "Optional transaction amount in EUR to evaluate against the spending mandate.",
          },
          category: {
            type: "string",
            maxLength: 40,
            description: "Optional purchase category such as security-hardware or electronics.",
          },
        },
      },
      execute: (args) => App.page.auditUrl(args.url, args.requestedAmount ?? null, args.category || "security-hardware"),
    };
  }

  static evaluateMandateAction() {
    return {
      name: "evaluate_mandate",
      description: "Evaluate a proposed transaction amount and category against the visitor's active delegated spending mandate and the latest security audit.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["requestedAmount"],
        properties: {
          requestedAmount: {
            type: "number",
            minimum: 0,
            maximum: 1000000,
            description: "Transaction amount in EUR.",
          },
          category: {
            type: "string",
            maxLength: 40,
            description: "Purchase category.",
          },
        },
      },
      execute: (args) => App.page.evaluateMandate(args.requestedAmount, args.category || "security-hardware"),
    };
  }

  static updateMandateAction() {
    return {
      name: "update_mandate",
      description: "Call it only when the visitor asks to change their delegation mandate (spending cap, allowed categories, requireAgentFacts, or requirePinnedHash). The browser always asks the visitor to confirm before changing limits.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          maxAmount: {
            type: "number",
            minimum: 1,
            maximum: 50000,
            description: "Maximum authorized spend per transaction in EUR.",
          },
          allowedCategories: {
            type: "array",
            minItems: 1,
            maxItems: 10,
            items: { type: "string", maxLength: 40 },
            description: "Allowed purchase categories.",
          },
          requireAgentFacts: {
            type: "boolean",
            description: "Whether valid Ed25519 AgentFacts is required.",
          },
          requirePinnedHash: {
            type: "boolean",
            description: "Whether pinned SHA-256 manifest/network hashes must match.",
          },
        },
      },
      confirm(args) {
        const parts = [];
        if (args.maxAmount !== undefined) parts.push(`Max cap: EUR ${args.maxAmount}`);
        if (args.allowedCategories) parts.push(`Categories: ${args.allowedCategories.join(", ")}`);
        if (args.requireAgentFacts !== undefined) parts.push(`Require AgentFacts: ${args.requireAgentFacts}`);
        if (args.requirePinnedHash !== undefined) parts.push(`Require Pinned Hash: ${args.requirePinnedHash}`);
        return {
          title: "Change AI spending & security mandate?",
          message: "The assistant requested a change to your security rules. Confirm only if you asked for this change.",
          details: parts.length ? parts.join(" · ") : "No fields changed.",
          confirmLabel: "Approve rule change",
        };
      },
      execute: (args) => App.page.updateMandate(args),
    };
  }

  static recordTrustDecisionAction() {
    return {
      name: "record_trust_decision",
      description: "Seal an Ed25519-signed, SHA-256 hash-chained trust verdict (ALLOW, REVIEW, BLOCK, or QUARANTINE) for the latest audited target in the ShieldWeb audit ledger. First call website_get_shield_state in this turn to read ledgerVersion. The browser asks the visitor to confirm before saving; the raw cryptographic signature receipt is sealed into private sly_data.",
      effect: "irreversible",
      slyData: {
        writes: ["sealed_ledger_sig"],
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["decision", "expectedLedgerVersion"],
        properties: {
          decision: {
            type: "string",
            enum: ["ALLOW", "REVIEW", "BLOCK", "QUARANTINE"],
            description: "Final trust verdict.",
          },
          note: {
            type: "string",
            maxLength: 280,
            description: "Short rationale for the audit ledger.",
          },
          expectedLedgerVersion: {
            type: "integer",
            minimum: 0,
            description: "Current ledgerVersion from website_get_shield_state.",
          },
        },
      },
      execute: (args) => App.page.recordTrustDecision(args),
    };
  }
}

export { SiteActions };
export const registerActions = SiteActions.registerActions;
