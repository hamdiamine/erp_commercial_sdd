import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { StockInventoriesController } from "./stock-inventories.controller.js";
import {
  cancelStockInventoryBodySchema,
  createStockInventoryBodySchema,
  listStockInventoriesQuerySchema,
  stockInventoryIdParamsSchema,
  updateInventoryCountsBodySchema
} from "./stock-inventories.schema.js";

export function registerStockInventoriesRoutes(
  app: FastifyInstance,
  controller: StockInventoriesController
): void {
  app.get(
    "/api/inventory/inventories",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listStockInventoriesQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/inventory/inventories/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: stockInventoryIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/inventory/inventories",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createStockInventoryBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/inventory/inventories/:id/counts",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: stockInventoryIdParamsSchema,
          body: updateInventoryCountsBodySchema
        })
      ]
    },
    controller.updateCounts
  );

  app.post(
    "/api/inventory/inventories/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: stockInventoryIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/inventory/inventories/:id/cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: stockInventoryIdParamsSchema,
          body: cancelStockInventoryBodySchema
        })
      ]
    },
    controller.cancel
  );
}
