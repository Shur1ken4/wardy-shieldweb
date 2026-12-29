// Public read action shared by Wardy ShieldWeb's bridge frame with any WWAW caller.
// Never exposes a visitor's mandate, audit ledger, or keys.
import { App } from "../script.js";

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
  }
}

export const registerActions = BridgeActions.registerActions;
