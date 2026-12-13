import type { FastifyInstance } from "fastify";
import type { TenantRepository } from "./tenant.repository.js";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { TenantsController } from "./tenants.controller.js";
import { updateTenantRequestSchema } from "./tenants.schema.js";
import { TenantsService } from "./tenants.service.js";

export function registerTenantsRoutes(
  app: FastifyInstance,
  deps: { repository: TenantRepository }
): void {
  const service = new TenantsService(deps.repository);
  const controller = new TenantsController(service);

  app.get("/api/tenants/current", { preHandler: [requireTenantContext] }, controller.getCurrent);

  app.patch(
    "/api/tenants/current",
    {
      preHandler: [requireTenantContext, validateRequest({ body: updateTenantRequestSchema })]
    },
    controller.updateCurrent
  );
}
