// Registers Wardy ShieldWeb's operations with the official WWAW browser runtime.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getShieldStateAction());
    actions.register(SiteActions.auditAgentSiteAction());
    actions.register(SiteActions.evaluateMandateAction());
    actions.register(SiteActions.updateMandateAction());
    actions.register(SiteActions.recordTrustDecisionAction());
  }

  static getShieldStateAction() {
    return {
      name: "get_shield_state",
      description: "Read the visitor's active delegation mandate, latest audited target report (trust score, OWASP findings, SHA-256 digests, Ed25519 AgentFacts status), audit ledger with its current ledgerVersion, and the Meridian Market demo link. Call first in every turn that needs state.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static auditAgentSiteAction() {
    return {
      name: "audit_agent_site",
      description: "Fetch a target WWAW website's agent-manifest.json, resolved network JSON, CORS headers, and /.well-known/agent-facts.json directly from the browser. Computes SHA-256 digests, verifies Ed25519 signatures, runs OWASP ASI01-ASI10 checks, and updates the live UI.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: {
            type: "string",
            maxLength: 500,
            description: "Target site or manifest URL (https://..., or http://localhost:... for local dev).",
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
      description: "Call it only when the visitor asks to change their delegation mandate (spending cap, allowed categories, requireAgentFacts, or requirePinnedHash).",
      effect: "write",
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
      execute: (args) => App.page.updateMandate(args),
    };
  }

  static recordTrustDecisionAction() {
    return {
      name: "record_trust_decision",
      description: "Record an immutable trust verdict (ALLOW, REVIEW, BLOCK, or QUARANTINE) for the latest audited target in the ShieldWeb audit ledger. First call website_get_shield_state in this turn to read ledgerVersion. The browser asks the visitor to confirm before saving.",
      effect: "irreversible",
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

export const registerActions = SiteActions.registerActions;
