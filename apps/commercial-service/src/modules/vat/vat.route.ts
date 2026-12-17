import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { VatController } from "./vat.controller.js";
import {
  createVatBodySchema,
  listVatQuerySchema,
  updateVatBodySchema,
  updateVatStatusBodySchema,
  vatIdParamsSchema
} from "./vat.schema.js";

export function registerVatRoutes(app: FastifyInstance, controller: VatController): void {
  app.get(
    "/api/referentials/vat",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listVatQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/vat/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: vatIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/referentials/vat",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createVatBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/referentials/vat/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: vatIdParamsSchema,
          body: updateVatBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/vat/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: vatIdParamsSchema,
          body: updateVatStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
