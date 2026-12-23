import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { CreditNotesController } from "./credit-notes.controller.js";
import {
  createCreditNoteBodySchema,
  createCreditNoteFromInvoiceBodySchema,
  creditNoteIdParamsSchema,
  creditNotePdfQuerySchema,
  fromInvoiceParamsSchema,
  listCreditNotesQuerySchema,
  reopenCreditNoteSourcesBodySchema,
  updateCreditNoteBodySchema
} from "./credit-notes.schema.js";

export function registerCreditNotesRoutes(
  app: FastifyInstance,
  controller: CreditNotesController
): void {
  app.get(
    "/api/sales/credit-notes",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listCreditNotesQuerySchema })
      ]
    },
    controller.list
  );

  app.post(
    "/api/sales/credit-notes",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createCreditNoteBodySchema })
      ]
    },
    controller.create
  );

  app.post(
    "/api/sales/credit-notes/from-invoice/:invoiceId",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: fromInvoiceParamsSchema,
          body: createCreditNoteFromInvoiceBodySchema
        })
      ]
    },
    controller.createFromInvoice
  );

  app.get(
    "/api/sales/credit-notes/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: creditNoteIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.patch(
    "/api/sales/credit-notes/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: creditNoteIdParamsSchema,
          body: updateCreditNoteBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/sales/credit-notes/:id/submit",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: creditNoteIdParamsSchema })
      ]
    },
    controller.submit
  );

  app.post(
    "/api/sales/credit-notes/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: creditNoteIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/sales/credit-notes/:id/reopen-sources",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: creditNoteIdParamsSchema,
          body: reopenCreditNoteSourcesBodySchema
        })
      ]
    },
    controller.reopenSources
  );

  app.get(
    "/api/sales/credit-notes/:id/pdf",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: creditNoteIdParamsSchema,
          query: creditNotePdfQuerySchema
        })
      ]
    },
    controller.pdf
  );
}
