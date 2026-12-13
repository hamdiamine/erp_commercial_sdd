import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";

describe("api-gateway smoke test", () => {
  const app = buildApp();

  afterAll(async () => {
    await app.close();
  });

  it("GET /health returns status ok and service name", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/health"
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: "ok",
      service: "api-gateway"
    });
  });
});
