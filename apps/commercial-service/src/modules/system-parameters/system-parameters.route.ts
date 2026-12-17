import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { SystemParametersController } from "./system-parameters.controller.js";
import {
  listSystemParametersQuerySchema,
  systemParameterIdParamsSchema,
  updateSystemParameterBodySchema
} from "./system-parameters.schema.js";

/**
 * Routes Paramètres Généraux :
 * Lecture, filtrage et édition de valeur uniquement.
 * Aucun endpoint POST (création) ni DELETE (suppression) n'est exposé.
 */
export function registerSystemParametersRoutes(
  app: FastifyInstance,
  controller: SystemParametersController
): void {
  app.get(
    "/api/referentials/parameters",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listSystemParametersQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/parameters/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: systemParameterIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.patch(
    "/api/referentials/parameters/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: systemParameterIdParamsSchema,
          body: updateSystemParameterBodySchema
        })
      ]
    },
    controller.updateValue
  );
}
