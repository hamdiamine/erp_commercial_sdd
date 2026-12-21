import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_UUID = "11111111-1111-4111-8111-111111111111";

describe("API Gateway — Sales Flow Lot 5 (Delivery Notes & Multi-BL Consolidation)", () => {
  it("routes /api/sales/delivery-notes* to commercial-service with granular RBAC", () => {
    expect(resolveRoute("GET", "/api/sales/delivery-notes")).toMatchObject({
      target: "commercial",
      access: { kind: "permissions" }
    });

    expect(
      resolveRoute("GET", `/api/sales/delivery-notes/deliverable-lines?clientId=${SAMPLE_UUID}`)
    ).toMatchObject({
      target: "commercial",
      access: { kind: "permissions" }
    });

    expect(
      resolveRoute("GET", `/api/sales/orders/deliverable-lines?clientId=${SAMPLE_UUID}`)
    ).toMatchObject({
      target: "commercial",
      access: { kind: "permissions" }
    });

    expect(resolveRoute("POST", "/api/sales/delivery-notes")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["delivery_note:create", "sales.delivery_notes.write"]
      }
    });

    expect(resolveRoute("POST", `/api/sales/delivery-notes/from-order/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["delivery_note:create", "sales.delivery_notes.write"]
      }
    });

    expect(resolveRoute("POST", `/api/sales/delivery-notes/${SAMPLE_UUID}/validate`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["delivery_note:validate", "sales.delivery_notes.validate"]
      }
    });

    expect(resolveRoute("POST", `/api/sales/delivery-notes/${SAMPLE_UUID}/cancel`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["delivery_note:cancel", "sales.delivery_notes.cancel"]
      }
    });

    expect(resolveRoute("GET", `/api/sales/delivery-notes/${SAMPLE_UUID}/pdf?valued=false`)).toMatchObject({
      target: "commercial",
      access: { kind: "permissions" }
    });

    expect(resolveRoute("POST", "/api/sales/invoices/from-delivery-notes")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["invoice:create", "sales.invoices.write"]
      }
    });

    expect(resolveRoute("POST", `/api/sales/invoices/from-quote/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["invoice:create", "sales.invoices.write"]
      }
    });
  });
});
