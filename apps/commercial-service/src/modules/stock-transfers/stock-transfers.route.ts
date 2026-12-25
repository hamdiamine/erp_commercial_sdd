import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { StockTransfersController } from "./stock-transfers.controller.js";
import {
  cancelStockTransferBodySchema,
  createStockTransferBodySchema,
  listStockTransfersQuerySchema,
  stockTransferIdParamsSchema,
  updateStockTransferBodySchema
} from "./stock-transfers.schema.js";

export function registerStockTransfersRoutes(
  app: FastifyInstance,
  controller: StockTransfersController
): void {
  app.get(
    "/api/inventory/transfers",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listStockTransfersQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/inventory/transfers/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: stockTransferIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/inventory/transfers",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createStockTransferBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/inventory/transfers/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: stockTransferIdParamsSchema,
          body: updateStockTransferBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/inventory/transfers/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: stockTransferIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/inventory/transfers/:id/cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: stockTransferIdParamsSchema,
          body: cancelStockTransferBodySchema
        })
      ]
    },
    controller.cancel
  );
}
