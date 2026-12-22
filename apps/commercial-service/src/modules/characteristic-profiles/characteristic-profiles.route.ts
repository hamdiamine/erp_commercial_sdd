import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { CharacteristicProfilesController } from "./characteristic-profiles.controller.js";
import {
  characteristicProfileIdParamsSchema,
  createCharacteristicProfileBodySchema,
  listCharacteristicProfilesQuerySchema,
  resolveCharacteristicProfileQuerySchema,
  updateCharacteristicProfileBodySchema,
  updateCharacteristicProfileStatusBodySchema
} from "./characteristic-profiles.schema.js";

export function registerCharacteristicProfilesRoutes(
  app: FastifyInstance,
  controller: CharacteristicProfilesController
): void {
  app.get(
    "/api/referentials/characteristic-profiles",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listCharacteristicProfilesQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/characteristic-profiles/resolve",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: resolveCharacteristicProfileQuerySchema })
      ]
    },
    controller.resolve
  );

  app.get(
    "/api/referentials/characteristic-profiles/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: characteristicProfileIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/referentials/characteristic-profiles",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createCharacteristicProfileBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/referentials/characteristic-profiles/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: characteristicProfileIdParamsSchema,
          body: updateCharacteristicProfileBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/characteristic-profiles/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: characteristicProfileIdParamsSchema,
          body: updateCharacteristicProfileStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
