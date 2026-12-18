import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { SalesPricingController } from "./sales-pricing.controller.js";
import { resolveSalesPricingBodySchema } from "./sales-pricing.schema.js";

export function registerSalesPricingRoutes(
  app: FastifyInstance,
  controller: SalesPricingController
): void {
  app.post(
    "/api/sales/pricing/resolve",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: resolveSalesPricingBodySchema })
      ]
    },
    controller.resolve
  );
}
