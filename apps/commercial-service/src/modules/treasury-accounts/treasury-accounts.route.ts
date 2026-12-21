import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { TreasuryAccountsController } from "./treasury-accounts.controller.js";
import {
  createTreasuryAccountBodySchema,
  listTreasuryAccountsQuerySchema,
  listTreasuryMovementsQuerySchema,
  treasuryAccountIdParamsSchema,
  updateTreasuryAccountBodySchema,
  updateTreasuryAccountStatusBodySchema
} from "./treasury-accounts.schema.js";

export function registerTreasuryAccountsRoutes(
  app: FastifyInstance,
  controller: TreasuryAccountsController
): void {
  app.get(
    "/api/treasury/accounts",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listTreasuryAccountsQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/treasury/accounts/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: treasuryAccountIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.get(
    "/api/treasury/accounts/:id/movements",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: treasuryAccountIdParamsSchema,
          query: listTreasuryMovementsQuerySchema
        })
      ]
    },
    controller.listMovements
  );

  app.post(
    "/api/treasury/accounts",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createTreasuryAccountBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/treasury/accounts/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: treasuryAccountIdParamsSchema,
          body: updateTreasuryAccountBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/treasury/accounts/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: treasuryAccountIdParamsSchema,
          body: updateTreasuryAccountStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
