import type { FastifyInstance } from "fastify";
import type { AuditRepository } from "./audit.repository.js";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { AuditController } from "./audit.controller.js";
import { listAuditLogsQuerySchema } from "./audit.schema.js";
import { AuditService } from "./audit.service.js";

export function registerAuditRoutes(
  app: FastifyInstance,
  deps: { repository: AuditRepository }
): void {
  const service = new AuditService(deps.repository);
  const controller = new AuditController(service);

  app.get(
    "/api/audit-logs",
    {
      preHandler: [requireTenantContext, validateRequest({ query: listAuditLogsQuerySchema })]
    },
    controller.list
  );
}
