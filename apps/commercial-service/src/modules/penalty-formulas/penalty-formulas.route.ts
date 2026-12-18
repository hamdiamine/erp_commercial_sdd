import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { PenaltyFormulasController } from "./penalty-formulas.controller.js";
import {
  createPenaltyFormulaBodySchema,
  listPenaltyFormulasQuerySchema,
  penaltyFormulaIdParamsSchema,
  simulatePenaltyFormulaBodySchema,
  updatePenaltyFormulaBodySchema,
  updatePenaltyFormulaStatusBodySchema
} from "./penalty-formulas.schema.js";

export function registerPenaltyFormulasRoutes(
  app: FastifyInstance,
  controller: PenaltyFormulasController
): void {
  app.get(
    "/api/referentials/penalty-formulas",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listPenaltyFormulasQuerySchema })
      ]
    },
    controller.list
  );

  app.post(
    "/api/referentials/penalty-formulas",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createPenaltyFormulaBodySchema })
      ]
    },
    controller.create
  );

  app.post(
    "/api/referentials/penalty-formulas/simulate",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: simulatePenaltyFormulaBodySchema })
      ]
    },
    controller.simulate
  );

  app.get(
    "/api/referentials/penalty-formulas/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: penaltyFormulaIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.patch(
    "/api/referentials/penalty-formulas/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: penaltyFormulaIdParamsSchema,
          body: updatePenaltyFormulaBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/penalty-formulas/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: penaltyFormulaIdParamsSchema,
          body: updatePenaltyFormulaStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
