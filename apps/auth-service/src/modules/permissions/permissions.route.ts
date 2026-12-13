import type { FastifyInstance } from "fastify";
import type { AuthRepository } from "../../lib/repository.js";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { PermissionsController } from "./permissions.controller.js";
import { PermissionsService } from "./permissions.service.js";

export function registerPermissionsRoutes(
  app: FastifyInstance,
  deps: { repository: AuthRepository }
): void {
  const service = new PermissionsService(deps.repository);
  const controller = new PermissionsController(service);

  app.get("/api/permissions", { preHandler: [requireTenantContext] }, controller.list);
}
