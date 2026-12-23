import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { Client360Controller } from "./client-360.controller.js";
import {
  client360DashboardQuerySchema,
  client360ParamsSchema,
  client360StatementQuerySchema
} from "./client-360.schema.js";

export function registerClient360Routes(
  app: FastifyInstance,
  controller: Client360Controller
): void {
  app.get(
    "/api/clients/:id/dashboard",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: client360ParamsSchema,
          query: client360DashboardQuerySchema
        })
      ]
    },
    controller.getDashboard
  );

  app.get(
    "/api/clients/:id/statement",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: client360ParamsSchema,
          query: client360StatementQuerySchema
        })
      ]
    },
    controller.getStatement
  );
}
