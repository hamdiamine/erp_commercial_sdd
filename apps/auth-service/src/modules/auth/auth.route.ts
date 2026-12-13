import type { FastifyInstance } from "fastify";
import type { AuthServiceConfig } from "../../config.js";
import type { AuthEventPublisher } from "../../lib/kafka.js";
import type { AuthRepository } from "../../lib/repository.js";
import {
  requireInternalGateway,
  requireTenantContext
} from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { AuthController } from "./auth.controller.js";
import { internalUserIdParamSchema, loginRequestSchema } from "./auth.schema.js";
import { AuthService } from "./auth.service.js";

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: {
    repository: AuthRepository;
    eventPublisher: AuthEventPublisher;
    config: AuthServiceConfig;
  }
): void {
  const service = new AuthService(deps.repository, deps.eventPublisher, deps.config);
  const controller = new AuthController(service, deps.config);

  app.post(
    "/api/auth/login",
    { preHandler: [validateRequest({ body: loginRequestSchema })] },
    controller.login
  );

  app.post("/api/auth/refresh", controller.refresh);
  app.post("/api/auth/logout", controller.logout);

  app.get("/api/auth/me", { preHandler: [requireTenantContext] }, controller.me);

  app.get(
    "/internal/users/:userId/permissions",
    {
      preHandler: [
        requireInternalGateway(deps.config.internalApiSecret),
        validateRequest({ params: internalUserIdParamSchema })
      ]
    },
    controller.internalPermissions
  );
}
