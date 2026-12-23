import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { PricingController } from "./pricing.controller.js";
import {
  availablePricingArticlesQuerySchema,
  createPricingBodySchema,
  listPricingQuerySchema,
  openPricingPeriodBodySchema,
  pricingIdParamsSchema,
  updatePricingStatusBodySchema
} from "./pricing.schema.js";

export function registerPricingRoutes(
  app: FastifyInstance,
  controller: PricingController
): void {
  app.get(
    "/api/referentials/pricing",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listPricingQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/pricing/available-articles",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: availablePricingArticlesQuerySchema })
      ]
    },
    controller.listAvailableArticles
  );

  app.get(
    "/api/referentials/pricing/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: pricingIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/referentials/pricing",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createPricingBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/referentials/pricing/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: pricingIdParamsSchema,
          body: updatePricingStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );

  app.get(
    "/api/referentials/pricing/:id/periods",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: pricingIdParamsSchema })
      ]
    },
    controller.listPeriods
  );

  app.post(
    "/api/referentials/pricing/:id/periods",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: pricingIdParamsSchema,
          body: openPricingPeriodBodySchema
        })
      ]
    },
    controller.openPeriod
  );
}
