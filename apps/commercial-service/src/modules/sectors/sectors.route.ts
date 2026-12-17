import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { SectorsController } from "./sectors.controller.js";
import {
  createSectorBodySchema,
  listSectorsQuerySchema,
  sectorIdParamsSchema,
  updateSectorBodySchema,
  updateSectorStatusBodySchema
} from "./sectors.schema.js";

export function registerSectorsRoutes(
  app: FastifyInstance,
  controller: SectorsController
): void {
  app.get(
    "/api/referentials/sectors",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listSectorsQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/sectors/tree",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listSectorsQuerySchema })
      ]
    },
    controller.getTree
  );

  app.get(
    "/api/referentials/sectors/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: sectorIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/referentials/sectors",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createSectorBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/referentials/sectors/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: sectorIdParamsSchema,
          body: updateSectorBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/sectors/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: sectorIdParamsSchema,
          body: updateSectorStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
