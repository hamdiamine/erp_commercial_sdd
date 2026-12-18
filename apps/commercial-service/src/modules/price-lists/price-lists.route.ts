import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { PriceListsController } from "./price-lists.controller.js";
import {
  createPriceListBodySchema,
  duplicatePriceListBodySchema,
  listPriceListsQuerySchema,
  priceListIdParamsSchema,
  resolvePriceBodySchema,
  updatePriceListBodySchema
} from "./price-lists.schema.js";

export function registerPriceListsRoutes(
  app: FastifyInstance,
  controller: PriceListsController
): void {
  app.get(
    "/api/referentials/price-lists",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listPriceListsQuerySchema })
      ]
    },
    controller.list
  );

  app.post(
    "/api/referentials/price-lists",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createPriceListBodySchema })
      ]
    },
    controller.create
  );

  app.post(
    "/api/referentials/price-lists/resolve",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: resolvePriceBodySchema })
      ]
    },
    controller.resolve
  );

  app.get(
    "/api/referentials/price-lists/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: priceListIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.patch(
    "/api/referentials/price-lists/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: priceListIdParamsSchema,
          body: updatePriceListBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/referentials/price-lists/:id/activate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: priceListIdParamsSchema })
      ]
    },
    controller.activate
  );

  app.post(
    "/api/referentials/price-lists/:id/archive",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: priceListIdParamsSchema })
      ]
    },
    controller.archive
  );

  app.post(
    "/api/referentials/price-lists/:id/duplicate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: priceListIdParamsSchema,
          body: duplicatePriceListBodySchema
        })
      ]
    },
    controller.duplicate
  );
}
