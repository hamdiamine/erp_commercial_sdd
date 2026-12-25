import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { GoodsReceiptsController } from "./goods-receipts.controller.js";
import {
  createGoodsReceiptBodySchema,
  goodsReceiptIdParamsSchema,
  listGoodsReceiptsQuerySchema,
  updateGoodsReceiptBodySchema
} from "./goods-receipts.schema.js";

export function registerGoodsReceiptsRoutes(
  app: FastifyInstance,
  controller: GoodsReceiptsController
): void {
  app.get(
    "/api/purchasing/receipts",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listGoodsReceiptsQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/purchasing/receipts/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: goodsReceiptIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/purchasing/receipts",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createGoodsReceiptBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/purchasing/receipts/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: goodsReceiptIdParamsSchema,
          body: updateGoodsReceiptBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/purchasing/receipts/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: goodsReceiptIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/purchasing/receipts/:id/cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: goodsReceiptIdParamsSchema })
      ]
    },
    controller.cancel
  );
}
