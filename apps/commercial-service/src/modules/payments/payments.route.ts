import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { PaymentsController } from "./payments.controller.js";
import {
  allocatePaymentBodySchema,
  cancelPaymentBodySchema,
  createPaymentBodySchema,
  customerIdParamsSchema,
  deallocatePaymentBodySchema,
  listPaymentsQuerySchema,
  paymentAllocationIdParamsSchema,
  paymentIdParamsSchema,
  receiptPdfQuerySchema,
  updateWithholdingCertificateBodySchema
} from "./payments.schema.js";

export function registerPaymentsRoutes(
  app: FastifyInstance,
  controller: PaymentsController
): void {
  app.get(
    "/api/payments",
    {
      preHandler: [requireTenantContext, validateRequest({ query: listPaymentsQuerySchema })]
    },
    controller.list
  );

  app.post(
    "/api/payments",
    {
      preHandler: [requireTenantContext, validateRequest({ body: createPaymentBodySchema })]
    },
    controller.create
  );

  app.get(
    "/api/payments/customers/:customerId/unpaid-invoices",
    {
      preHandler: [requireTenantContext, validateRequest({ params: customerIdParamsSchema })]
    },
    controller.getCustomerUnpaidInvoices
  );

  app.get(
    "/api/payments/:id",
    {
      preHandler: [requireTenantContext, validateRequest({ params: paymentIdParamsSchema })]
    },
    controller.getById
  );

  app.post(
    "/api/payments/:id/allocations",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: paymentIdParamsSchema, body: allocatePaymentBodySchema })
      ]
    },
    controller.allocate
  );

  app.delete(
    "/api/payments/:id/allocations/:allocationId",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: paymentAllocationIdParamsSchema,
          body: deallocatePaymentBodySchema
        })
      ]
    },
    controller.deallocate
  );

  app.patch(
    "/api/payments/:id/withholding-certificate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: paymentIdParamsSchema,
          body: updateWithholdingCertificateBodySchema
        })
      ]
    },
    controller.updateWithholdingCertificate
  );

  app.post(
    "/api/payments/:id/cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: paymentIdParamsSchema, body: cancelPaymentBodySchema })
      ]
    },
    controller.cancel
  );

  app.get(
    "/api/payments/:id/receipt-pdf",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: paymentIdParamsSchema, query: receiptPdfQuerySchema })
      ]
    },
    controller.getReceiptPdf
  );
}
