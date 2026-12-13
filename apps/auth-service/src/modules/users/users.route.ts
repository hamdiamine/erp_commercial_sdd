import type { FastifyInstance } from "fastify";
import type { AuthEventPublisher } from "../../lib/kafka.js";
import type { AuthRepository } from "../../lib/repository.js";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { UsersController } from "./users.controller.js";
import {
  createUserRequestSchema,
  listUsersQuerySchema,
  updateUserRequestSchema,
  updateUserRolesRequestSchema,
  userIdParamSchema
} from "./users.schema.js";
import { UsersService } from "./users.service.js";

export function registerUsersRoutes(
  app: FastifyInstance,
  deps: { repository: AuthRepository; eventPublisher: AuthEventPublisher }
): void {
  const service = new UsersService(deps.repository, deps.eventPublisher);
  const controller = new UsersController(service);

  app.get(
    "/api/users",
    {
      preHandler: [requireTenantContext, validateRequest({ query: listUsersQuerySchema })]
    },
    controller.list
  );

  app.post(
    "/api/users",
    {
      preHandler: [requireTenantContext, validateRequest({ body: createUserRequestSchema })]
    },
    controller.create
  );

  app.patch(
    "/api/users/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: userIdParamSchema, body: updateUserRequestSchema })
      ]
    },
    controller.update
  );

  app.put(
    "/api/users/:id/roles",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: userIdParamSchema, body: updateUserRolesRequestSchema })
      ]
    },
    controller.replaceRoles
  );
}
