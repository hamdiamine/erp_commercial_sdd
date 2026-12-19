import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { QuotesController } from "./quotes.controller.js";
import {
  createQuoteBodySchema,
  listQuotesQuerySchema,
  quoteIdParamsSchema,
  quotePdfQuerySchema,
  rejectQuoteBodySchema,
  unlockExpiredQuoteBodySchema,
  updateQuoteBodySchema
} from "./quotes.schema.js";

export function registerQuotesRoutes(
  app: FastifyInstance,
  controller: QuotesController
): void {
  app.get(
    "/api/sales/quotes",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listQuotesQuerySchema })
      ]
    },
    controller.list
  );

  app.post(
    "/api/sales/quotes",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createQuoteBodySchema })
      ]
    },
    controller.create
  );

  app.get(
    "/api/sales/quotes/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: quoteIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.patch(
    "/api/sales/quotes/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: quoteIdParamsSchema,
          body: updateQuoteBodySchema
        })
      ]
    },
    controller.update
  );

  app.post(
    "/api/sales/quotes/:id/submit",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: quoteIdParamsSchema })
      ]
    },
    controller.submit
  );

  app.post(
    "/api/sales/quotes/:id/validate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: quoteIdParamsSchema })
      ]
    },
    controller.validate
  );

  app.post(
    "/api/sales/quotes/:id/reject",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: quoteIdParamsSchema,
          body: rejectQuoteBodySchema
        })
      ]
    },
    controller.reject
  );

  app.post(
    "/api/sales/quotes/:id/revise",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: quoteIdParamsSchema })
      ]
    },
    controller.revise
  );

  app.post(
    "/api/sales/quotes/:id/unlock-expired",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: quoteIdParamsSchema,
          body: unlockExpiredQuoteBodySchema
        })
      ]
    },
    controller.unlockExpired
  );

  app.get(
    "/api/sales/quotes/:id/pdf",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: quoteIdParamsSchema,
          query: quotePdfQuerySchema
        })
      ]
    },
    controller.pdf
  );
}
