import type { HealthResponse } from "./health.schema.js";

export const SERVICE_NAME = "audit-service" as const;

export class HealthService {
  getStatus(): HealthResponse {
    return {
      status: "ok",
      service: SERVICE_NAME
    };
  }
}
