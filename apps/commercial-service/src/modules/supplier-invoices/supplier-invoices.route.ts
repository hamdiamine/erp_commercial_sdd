import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { SupplierInvoicesController } from "./supplier-invoices.controller.js";
import {
  createSupplierInvoiceBodySchema,
  listSupplierInvoicesQuerySchema,
  supplierInvoiceIdParamsSchema,
  updateSupplierInvoiceBodySchema
} from "./supplier-invoices.schema.js";

export function registerSupplierInvoicesRoutes(
  app: FastifyInstance,
  controller: SupplierInvoicesController
): void {
  app.get(
    "/api/purchasing/invoices",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listSupplierInvoicesQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/purchasing/invoices/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: supplierInvoiceIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/purchasing/invoices",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createSupplierInvoiceBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/purchasing/invoices/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: supplierInvoiceIdParamsSchema,
          body: updateSupplierInvoiceBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/purchasing/invoices/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: supplierInvoiceIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/purchasing/invoices/:id/cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: supplierInvoiceIdParamsSchema })
      ]
    },
    controller.cancel
  );
}
