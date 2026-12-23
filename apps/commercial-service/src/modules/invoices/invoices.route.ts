import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { InvoicesController } from "./invoices.controller.js";
import {
  cancelValidationBodySchema,
  createInvoiceBodySchema,
  createInvoiceFromDeliveryNotesBodySchema,
  createInvoiceFromOrderBodySchema,
  createInvoiceFromQuoteBodySchema,
  fromOrderParamsSchema,
  fromQuoteParamsSchema,
  invoiceIdParamsSchema,
  invoicePdfQuerySchema,
  listInvoicesQuerySchema,
  updateInvoiceBodySchema
} from "./invoices.schema.js";

export function registerInvoicesRoutes(
  app: FastifyInstance,
  controller: InvoicesController
): void {
  app.get(
    "/api/sales/invoices",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listInvoicesQuerySchema })
      ]
    },
    controller.list
  );

  app.post(
    "/api/sales/invoices",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createInvoiceBodySchema })
      ]
    },
    controller.create
  );

  app.post(
    "/api/sales/invoices/from-quote/:quoteId",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: fromQuoteParamsSchema,
          body: createInvoiceFromQuoteBodySchema
        })
      ]
    },
    controller.createFromQuote
  );

  app.post(
    "/api/sales/invoices/from-order/:orderId",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: fromOrderParamsSchema,
          body: createInvoiceFromOrderBodySchema
        })
      ]
    },
    controller.createFromOrder
  );

  // OpenAPI alias for order-to-invoice conversion
  app.post(
    "/api/sales/orders/:id/create-invoice",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: invoiceIdParamsSchema,
          body: createInvoiceFromOrderBodySchema
        })
      ]
    },
    controller.createFromOrder
  );

  app.post(
    "/api/sales/invoices/from-delivery-notes",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createInvoiceFromDeliveryNotesBodySchema })
      ]
    },
    controller.createFromDeliveryNotes
  );

  app.get(
    "/api/sales/invoices/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: invoiceIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.patch(
    "/api/sales/invoices/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: invoiceIdParamsSchema,
          body: updateInvoiceBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/sales/invoices/:id/duplicate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: invoiceIdParamsSchema })
      ]
    },
    controller.duplicate
  );

  app.post(
    "/api/sales/invoices/:id/submit",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: invoiceIdParamsSchema })
      ]
    },
    controller.submit
  );

  app.post(
    "/api/sales/invoices/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: invoiceIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/sales/invoices/:id/cancel-validation",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: invoiceIdParamsSchema,
          body: cancelValidationBodySchema
        })
      ]
    },
    controller.cancelValidation
  );

  app.get(
    "/api/sales/invoices/:id/pdf",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: invoiceIdParamsSchema,
          query: invoicePdfQuerySchema
        })
      ]
    },
    controller.pdf
  );
}
