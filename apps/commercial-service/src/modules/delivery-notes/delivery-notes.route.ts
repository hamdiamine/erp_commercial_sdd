import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { DeliveryNotesController } from "./delivery-notes.controller.js";
import {
  cancelDeliveryNoteBodySchema,
  createDeliveryNoteBodySchema,
  createDeliveryNoteFromOrderBodySchema,
  deliveryNoteFromOrderParamsSchema,
  deliveryNoteIdParamsSchema,
  deliveryNotePdfQuerySchema,
  listDeliverableLinesQuerySchema,
  listDeliveryNotesQuerySchema,
  updateDeliveryNoteBodySchema
} from "./delivery-notes.schema.js";

export function registerDeliveryNotesRoutes(
  app: FastifyInstance,
  controller: DeliveryNotesController
): void {
  app.get(
    "/api/sales/delivery-notes",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listDeliveryNotesQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/sales/delivery-notes/deliverable-lines",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listDeliverableLinesQuerySchema })
      ]
    },
    controller.listDeliverableLines
  );

  // Spec alias for deliverable order lines
  app.get(
    "/api/sales/orders/deliverable-lines",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listDeliverableLinesQuerySchema })
      ]
    },
    controller.listDeliverableLines
  );

  app.post(
    "/api/sales/delivery-notes",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createDeliveryNoteBodySchema })
      ]
    },
    controller.create
  );

  app.post(
    "/api/sales/delivery-notes/from-order/:orderId",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: deliveryNoteFromOrderParamsSchema,
          body: createDeliveryNoteFromOrderBodySchema
        })
      ]
    },
    controller.createFromOrder
  );

  app.get(
    "/api/sales/delivery-notes/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: deliveryNoteIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.patch(
    "/api/sales/delivery-notes/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: deliveryNoteIdParamsSchema,
          body: updateDeliveryNoteBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/sales/delivery-notes/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: deliveryNoteIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/sales/delivery-notes/:id/cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: deliveryNoteIdParamsSchema,
          body: cancelDeliveryNoteBodySchema
        })
      ]
    },
    controller.cancel
  );

  app.get(
    "/api/sales/delivery-notes/:id/pdf",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: deliveryNoteIdParamsSchema,
          query: deliveryNotePdfQuerySchema
        })
      ]
    },
    controller.pdf
  );
}
