import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { TreasuryRemittancesController } from "./treasury-remittances.controller.js";
import {
  batchClearRemittanceBodySchema,
  createRemittanceBodySchema,
  listPortfolioQuerySchema,
  listRemittancesQuerySchema,
  remittanceIdParamsSchema,
  remittancePdfQuerySchema
} from "./treasury-remittances.schema.js";

export function registerTreasuryRemittancesRoutes(
  app: FastifyInstance,
  controller: TreasuryRemittancesController
): void {
  app.get(
    "/api/treasury/remittances/portfolio",
    {
      preHandler: [requireTenantContext, validateRequest({ query: listPortfolioQuerySchema })]
    },
    controller.listPortfolio
  );

  app.get(
    "/api/treasury/remittances",
    {
      preHandler: [requireTenantContext, validateRequest({ query: listRemittancesQuerySchema })]
    },
    controller.list
  );

  app.post(
    "/api/treasury/remittances",
    {
      preHandler: [requireTenantContext, validateRequest({ body: createRemittanceBodySchema })]
    },
    controller.create
  );

  app.get(
    "/api/treasury/remittances/:id",
    {
      preHandler: [requireTenantContext, validateRequest({ params: remittanceIdParamsSchema })]
    },
    controller.getById
  );

  app.patch(
    "/api/treasury/remittances/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: remittanceIdParamsSchema, body: createRemittanceBodySchema })
      ]
    },
    controller.update
  );

  app.delete(
    "/api/treasury/remittances/:id",
    {
      preHandler: [requireTenantContext, validateRequest({ params: remittanceIdParamsSchema })]
    },
    controller.delete
  );

  app.post(
    "/api/treasury/remittances/:id/submit",
    {
      preHandler: [requireTenantContext, validateRequest({ params: remittanceIdParamsSchema })]
    },
    controller.submit
  );

  app.post(
    "/api/treasury/remittances/:id/revert-to-draft",
    {
      preHandler: [requireTenantContext, validateRequest({ params: remittanceIdParamsSchema })]
    },
    controller.revertToDraft
  );

  app.post(
    "/api/treasury/remittances/:id/clear-batch",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: remittanceIdParamsSchema, body: batchClearRemittanceBodySchema })
      ]
    },
    controller.clearBatch
  );

  app.get(
    "/api/treasury/remittances/:id/pdf",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: remittanceIdParamsSchema, query: remittancePdfQuerySchema })
      ]
    },
    controller.getPdf
  );
}
