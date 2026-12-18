import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_UUID = "11111111-1111-4111-8111-111111111111";

describe("API Gateway — Sales Flow Lot 2 Orders Route Policy & RBAC", () => {
  it("routes quote conversion endpoints to commercial-service", () => {
    expect(resolveRoute("POST", `/api/sales/orders/from-quote/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["order:create", "sales.orders.write"] }
    });
    expect(resolveRoute("POST", `/api/sales/quotes/${SAMPLE_UUID}/convert-to-order`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["order:create", "sales.orders.write"] }
    });
  });

  it("enforces granular RBAC permissions on /api/sales/orders/* endpoints", () => {
    expect(resolveRoute("POST", "/api/sales/orders")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["order:create", "sales.orders.write"] }
    });
    expect(resolveRoute("PATCH", `/api/sales/orders/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["order:create", "sales.orders.write"] }
    });
    expect(resolveRoute("POST", `/api/sales/orders/${SAMPLE_UUID}/unblock`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["order:unblock_credit", "sales.orders.unblock"] }
    });
    expect(resolveRoute("POST", `/api/sales/orders/${SAMPLE_UUID}/close`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["order:close_cancel", "sales.orders.close"] }
    });
    expect(resolveRoute("POST", `/api/sales/orders/${SAMPLE_UUID}/validate-cancel`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["order:close_cancel", "sales.orders.cancel.validate"] }
    });
    expect(resolveRoute("GET", `/api/sales/orders/${SAMPLE_UUID}/pdf?lang=fr`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["sales:read", "sales.orders.read", "order:create", "sales.orders.write"]
      }
    });
  });
});
