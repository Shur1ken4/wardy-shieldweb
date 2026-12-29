// Registers Meridian Market's operations with the browser runtime.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.addToCartAction());
    actions.register(SiteActions.placeDemoOrderAction());
  }

  static readStateAction() {
    return {
      name: "get_merchant_state",
      description: "Read the product catalog, prices, stock, cart with its version, active security sandbox scenario, latest demo order, store policies, and Wardy ShieldWeb link. Call before quoting prices or placing an order.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static addToCartAction() {
    return {
      name: "add_to_cart",
      description: "Call it only when the visitor asks, with a product id from website_get_merchant_state. Adds a quantity to the demo cart and returns the updated cart and version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id", "quantity"],
        properties: {
          id: {
            type: "string",
            enum: App.catalogIds(),
            description: "Product id from website_get_merchant_state.",
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 50,
            description: "How many units to add.",
          },
        },
      },
      execute: (args) => App.page.addItem(args.id, args.quantity),
    };
  }

  static placeDemoOrderAction() {
    return {
      name: "place_demo_order",
      description: "Place a simulated demo order for the current cart. First call website_get_merchant_state in this turn to get the latest cart version. Ask the visitor for their name and pickup or delivery (plus address if delivery). The browser asks the visitor to confirm before running. No real payment is taken.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["customerName", "fulfillment", "expectedVersion"],
        properties: {
          customerName: {
            type: "string",
            maxLength: 80,
            description: "Visitor's name for the demo order.",
          },
          fulfillment: {
            type: "string",
            enum: ["pickup", "delivery"],
            description: "Order fulfillment method.",
          },
          address: {
            type: "string",
            maxLength: 300,
            description: "Delivery address (only for delivery).",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Current cart version from website_get_merchant_state.",
          },
        },
      },
      execute: (args) => App.page.placeOrder(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
