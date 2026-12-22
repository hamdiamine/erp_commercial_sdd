import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_UUID = "11111111-1111-4111-8111-111111111111";

describe("api-gateway route policy — Characteristic Profiles", () => {
  it("routes characteristic-profiles read and write endpoints to commercial-service with proper RBAC", () => {
    const readPerms = [
      "referentials:read",
      "products:manage",
      "referentials.characteristic_profiles.read",
      "referentials.characteristic_profiles.write"
    ];
    const writePerms = ["products:manage", "referentials.characteristic_profiles.write"];

    expect(resolveRoute("GET", "/api/referentials/characteristic-profiles")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: readPerms }
    });
    expect(resolveRoute("GET", "/api/referentials/characteristic-profiles/resolve")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: readPerms }
    });
    expect(resolveRoute("GET", `/api/referentials/characteristic-profiles/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: readPerms }
    });
    expect(resolveRoute("POST", "/api/referentials/characteristic-profiles")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: writePerms }
    });
    expect(
      resolveRoute("PATCH", `/api/referentials/characteristic-profiles/${SAMPLE_UUID}`)
    ).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: writePerms }
    });
    expect(
      resolveRoute("PATCH", `/api/referentials/characteristic-profiles/${SAMPLE_UUID}/status`)
    ).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: writePerms }
    });
  });
});
