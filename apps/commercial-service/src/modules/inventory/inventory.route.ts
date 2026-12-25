import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { InventoryController } from "./inventory.controller.js";
import {
  createManualStockMovementBodySchema,
  listStockLevelsQuerySchema,
  listStockMovementsQuerySchema,
  reverseStockMovementBodySchema,
  reverseStockMovementParamsSchema
} from "./inventory.schema.js";

export function registerInventoryRoutes(
  app: FastifyInstance,
  controller: InventoryController
): void {
  app.get(
    "/api/inventory/stock",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listStockLevelsQuerySchema })
      ]
    },
    controller.listStockLevels
  );

  app.get(
    "/api/inventory/movements",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listStockMovementsQuerySchema })
      ]
    },
    controller.listStockMovements
  );

  app.post(
    "/api/inventory/movements/manual",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createManualStockMovementBodySchema })
      ]
    },
    controller.createManualMovement
  );

  app.post(
    "/api/inventory/movements/:id/reverse",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: reverseStockMovementParamsSchema,
          body: reverseStockMovementBodySchema
        })
      ]
    },
    controller.reverseMovement
  );
}
