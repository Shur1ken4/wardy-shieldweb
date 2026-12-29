// Public read action shared by Meridian Market's bridge frame with any WWAW caller.
// Returns only public catalog/policy/scenario facts (never a visitor's cart or personal data).
import { App } from "../script.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_merchant_state",
      description: "Read Meridian Market's public product catalog, prices, stock, store policies, and active security sandbox scenario. Changes nothing and returns no visitor data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.publicState("verified"),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
