import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { PurchaseOrdersController } from "./purchase-orders.controller.js";
import {
  createPurchaseOrderBodySchema,
  listPurchaseOrdersQuerySchema,
  motifActionBodySchema,
  purchaseOrderIdParamsSchema,
  updatePurchaseOrderBodySchema
} from "./purchase-orders.schema.js";

export function registerPurchaseOrdersRoutes(
  app: FastifyInstance,
  controller: PurchaseOrdersController
): void {
  app.get(
    "/api/purchasing/orders",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listPurchaseOrdersQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/purchasing/orders/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: purchaseOrderIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/purchasing/orders",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createPurchaseOrderBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/purchasing/orders/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: purchaseOrderIdParamsSchema,
          body: updatePurchaseOrderBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/purchasing/orders/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: purchaseOrderIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/purchasing/orders/:id/close",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: purchaseOrderIdParamsSchema,
          body: motifActionBodySchema
        })
      ]
    },
    controller.close
  );

  app.post(
    "/api/purchasing/orders/:id/cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: purchaseOrderIdParamsSchema,
          body: motifActionBodySchema
        })
      ]
    },
    controller.cancel
  );
}
