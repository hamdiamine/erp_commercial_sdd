import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { ReasonsDunningController } from "./reasons-dunning.controller.js";
import {
  createReasonActionBodySchema,
  listReasonsDunningQuerySchema,
  reasonActionIdParamsSchema,
  updateReasonActionBodySchema,
  updateReasonActionStatusBodySchema
} from "./reasons-dunning.schema.js";

export function registerReasonsDunningRoutes(
  app: FastifyInstance,
  controller: ReasonsDunningController
): void {
  app.get(
    "/api/referentials/reasons-dunning",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listReasonsDunningQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/reasons-dunning/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: reasonActionIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/referentials/reasons-dunning",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createReasonActionBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/referentials/reasons-dunning/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: reasonActionIdParamsSchema,
          body: updateReasonActionBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/reasons-dunning/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: reasonActionIdParamsSchema,
          body: updateReasonActionStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
