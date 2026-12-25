import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { SupplierCreditNotesController } from "./supplier-credit-notes.controller.js";
import {
  createSupplierCreditNoteBodySchema,
  listSupplierCreditNotesQuerySchema,
  supplierCreditNoteIdParamsSchema,
  updateSupplierCreditNoteBodySchema
} from "./supplier-credit-notes.schema.js";

export function registerSupplierCreditNotesRoutes(
  app: FastifyInstance,
  controller: SupplierCreditNotesController
): void {
  app.get(
    "/api/purchasing/credit-notes",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listSupplierCreditNotesQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/purchasing/credit-notes/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: supplierCreditNoteIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/purchasing/credit-notes",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createSupplierCreditNoteBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/purchasing/credit-notes/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: supplierCreditNoteIdParamsSchema,
          body: updateSupplierCreditNoteBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/purchasing/credit-notes/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: supplierCreditNoteIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/purchasing/credit-notes/:id/cancel",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: supplierCreditNoteIdParamsSchema })
      ]
    },
    controller.cancel
  );
}
