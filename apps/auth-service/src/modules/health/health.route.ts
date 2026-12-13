import type { FastifyInstance } from "fastify";
import { HealthController } from "./health.controller.js";
import { HealthService } from "./health.service.js";

export function registerHealthRoutes(app: FastifyInstance): void {
  const service = new HealthService();
  const controller = new HealthController(service);

  app.get("/health", controller.getHealth);
}
