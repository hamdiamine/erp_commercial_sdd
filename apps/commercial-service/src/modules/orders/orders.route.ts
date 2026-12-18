import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { OrdersController } from "./orders.controller.js";
import {
  closeOrCancelOrderBodySchema,
  convertQuoteToOrderBodySchema,
  createOrderBodySchema,
  fromQuoteParamsSchema,
  listOrdersQuerySchema,
  orderIdParamsSchema,
  orderPdfQuerySchema,
  unblockOrderBodySchema,
  updateOrderBodySchema,
  validateCancelOrderBodySchema
} from "./orders.schema.js";

export function registerOrdersRoutes(
  app: FastifyInstance,
  controller: OrdersController
): void {
  app.get(
    "/api/sales/orders",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listOrdersQuerySchema })
      ]
    },
    controller.list
  );

  app.post(
    "/api/sales/orders",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createOrderBodySchema })
      ]
    },
    controller.create
  );

  app.post(
    "/api/sales/orders/from-quote/:quoteId",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: fromQuoteParamsSchema,
          body: convertQuoteToOrderBodySchema
        })
      ]
    },
    controller.createFromQuote
  );

  // OpenAPI alias for quote-to-order conversion
  app.post(
    "/api/sales/quotes/:id/convert-to-order",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: orderIdParamsSchema,
          body: convertQuoteToOrderBodySchema
        })
      ]
    },
    controller.createFromQuote
  );

  app.get(
    "/api/sales/orders/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: orderIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.patch(
    "/api/sales/orders/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: orderIdParamsSchema,
          body: updateOrderBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/sales/orders/:id/unblock",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: orderIdParamsSchema,
          body: unblockOrderBodySchema
        })
      ]
    },
    controller.unblock
  );

  // OpenAPI alias
  app.post(
    "/api/sales/orders/:id/unblock-credit",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: orderIdParamsSchema,
          body: unblockOrderBodySchema
        })
      ]
    },
    controller.unblock
  );

  app.post(
    "/api/sales/orders/:id/close",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: orderIdParamsSchema,
          body: closeOrCancelOrderBodySchema
        })
      ]
    },
    controller.close
  );

  app.post(
    "/api/sales/orders/:id/request-cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: orderIdParamsSchema,
          body: closeOrCancelOrderBodySchema
        })
      ]
    },
    controller.requestCancel
  );

  app.post(
    "/api/sales/orders/:id/validate-cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: orderIdParamsSchema,
          body: validateCancelOrderBodySchema
        })
      ]
    },
    controller.validateCancel
  );

  // OpenAPI alias
  app.post(
    "/api/sales/orders/:id/decide-cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: orderIdParamsSchema,
          body: validateCancelOrderBodySchema
        })
      ]
    },
    controller.validateCancel
  );

  app.get(
    "/api/sales/orders/:id/pdf",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: orderIdParamsSchema,
          query: orderPdfQuerySchema
        })
      ]
    },
    controller.pdf
  );
}
