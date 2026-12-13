import cookie from "@fastify/cookie";
import Fastify, { type FastifyInstance } from "fastify";
import { loadAuthConfig, type AuthServiceConfig } from "./config.js";
import { NoopAuthEventPublisher, type AuthEventPublisher } from "./lib/kafka.js";
import { prisma } from "./lib/prisma.js";
import { PrismaAuthRepository, type AuthRepository } from "./lib/repository.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { attachCorrelationId } from "./middlewares/tenantContext.js";
import { registerAuthRoutes } from "./modules/auth/auth.route.js";
import { registerFiscalYearsRoutes } from "./modules/fiscal-years/fiscal-years.route.js";
import { registerHealthRoutes } from "./modules/health/health.route.js";
import { registerPermissionsRoutes } from "./modules/permissions/permissions.route.js";
import { registerRolesRoutes } from "./modules/roles/roles.route.js";
import { registerTenantsRoutes } from "./modules/tenants/tenants.route.js";
import { registerUsersRoutes } from "./modules/users/users.route.js";

export { SERVICE_NAME } from "./modules/health/health.service.js";
export { REFRESH_COOKIE_NAME } from "./modules/auth/auth.controller.js";

export interface AuthAppDeps {
  repository?: AuthRepository;
  eventPublisher?: AuthEventPublisher;
  config?: AuthServiceConfig;
}

export function buildApp(deps: AuthAppDeps = {}): FastifyInstance {
  const config = deps.config ?? loadAuthConfig();
  const repository = deps.repository ?? new PrismaAuthRepository(prisma);
  const eventPublisher = deps.eventPublisher ?? new NoopAuthEventPublisher();

  const app = Fastify({
    logger: false
  });

  app.register(cookie);
  app.addHook("preHandler", attachCorrelationId);
  app.setErrorHandler(errorHandler);

  registerHealthRoutes(app);
  registerAuthRoutes(app, { repository, eventPublisher, config });
  registerTenantsRoutes(app, { repository });
  registerFiscalYearsRoutes(app, { repository });
  registerUsersRoutes(app, { repository, eventPublisher });
  registerRolesRoutes(app, { repository, eventPublisher });
  registerPermissionsRoutes(app, { repository });

  return app;
}
