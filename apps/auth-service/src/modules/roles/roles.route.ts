import type { FastifyInstance } from "fastify";
import type { AuthEventPublisher } from "../../lib/kafka.js";
import type { AuthRepository } from "../../lib/repository.js";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { RolesController } from "./roles.controller.js";
import {
  createRoleRequestSchema,
  roleIdParamSchema,
  updateRolePermissionsRequestSchema,
  updateRoleRequestSchema
} from "./roles.schema.js";
import { RolesService } from "./roles.service.js";

export function registerRolesRoutes(
  app: FastifyInstance,
  deps: { repository: AuthRepository; eventPublisher: AuthEventPublisher }
): void {
  const service = new RolesService(deps.repository, deps.eventPublisher);
  const controller = new RolesController(service);

  app.get("/api/roles", { preHandler: [requireTenantContext] }, controller.list);

  app.post(
    "/api/roles",
    {
      preHandler: [requireTenantContext, validateRequest({ body: createRoleRequestSchema })]
    },
    controller.create
  );

  app.get(
    "/api/roles/:id",
    {
      preHandler: [requireTenantContext, validateRequest({ params: roleIdParamSchema })]
    },
    controller.getById
  );

  app.patch(
    "/api/roles/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: roleIdParamSchema, body: updateRoleRequestSchema })
      ]
    },
    controller.update
  );

  app.put(
    "/api/roles/:id/permissions",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: roleIdParamSchema, body: updateRolePermissionsRequestSchema })
      ]
    },
    controller.replacePermissions
  );

  app.delete(
    "/api/roles/:id",
    {
      preHandler: [requireTenantContext, validateRequest({ params: roleIdParamSchema })]
    },
    controller.delete
  );
}
