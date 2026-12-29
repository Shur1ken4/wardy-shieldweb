// Public read-only security oracle actions shared by Wardy ShieldWeb's bridge frame with any WWAW caller.
// Never exposes a visitor's mandate, Private Vault, audit ledger, or API keys.
import { App } from "../script.js";
import { SecurityEngine } from "../security-engine.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_shield_state",
      description: "Read Wardy ShieldWeb's public security standards, supported verification capabilities, and demo peer links. Changes nothing and returns no personal data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.publicState(),
    });

    actions.register({
      name: "get_owasp_rules",
      description: "List Wardy ShieldWeb's deterministic OWASP Agentic Top 10 (ASI01-ASI09) and WWAW Spec §4/§5/§7 security rules, severities, and remediation guidance.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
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
    });

    actions.register({
      name: "inspect_artifact_text",
      description: "Deterministically scan an untrusted prompt, tool description, or JSON snippet for OWASP ASI01 prompt injection, Markdown exfiltration, Plane-14 Unicode Tag smuggling, Base64 payloads, and embedded keys. Stateless and exposes zero visitor data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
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
        SecurityEngine.scanText(String(args?.text || ""), "peer-supplied-snippet", findings);
        return {
          clean: findings.length === 0,
          findingCount: findings.length,
          findings,
        };
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;
