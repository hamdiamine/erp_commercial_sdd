import Fastify, { type FastifyInstance } from "fastify";
import { prisma } from "./lib/prisma.js";
import {
  PrismaAuditRepository,
  type AuditRepository
} from "./modules/audit/audit.repository.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { attachCorrelationId } from "./middlewares/tenantContext.js";
import { registerAuditRoutes } from "./modules/audit/audit.route.js";
import { registerHealthRoutes } from "./modules/health/health.route.js";

export { SERVICE_NAME } from "./modules/health/health.service.js";

export interface AuditAppDeps {
  repository?: AuditRepository;
}

export function buildApp(deps: AuditAppDeps = {}): FastifyInstance {
  const repository = deps.repository ?? new PrismaAuditRepository(prisma);

  const app = Fastify({
    logger: false
  });

  app.addHook("preHandler", attachCorrelationId);
  app.setErrorHandler(errorHandler);

  registerHealthRoutes(app);
  registerAuditRoutes(app, { repository });

  return app;
}
