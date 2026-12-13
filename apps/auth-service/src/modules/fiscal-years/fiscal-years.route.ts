import type { FastifyInstance } from "fastify";
import type { FiscalYearRepository } from "./fiscal-year.repository.js";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { FiscalYearsController } from "./fiscal-years.controller.js";
import { createFiscalYearRequestSchema } from "./fiscal-years.schema.js";
import { FiscalYearsService } from "./fiscal-years.service.js";

export function registerFiscalYearsRoutes(
  app: FastifyInstance,
  deps: { repository: FiscalYearRepository }
): void {
  const service = new FiscalYearsService(deps.repository);
  const controller = new FiscalYearsController(service);

  app.get("/api/fiscal-years", { preHandler: [requireTenantContext] }, controller.list);

  app.post(
    "/api/fiscal-years",
    {
      preHandler: [requireTenantContext, validateRequest({ body: createFiscalYearRequestSchema })]
    },
    controller.create
  );
}
