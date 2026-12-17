import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { PaymentTermsController } from "./payment-terms.controller.js";
import {
  createPaymentTermBodySchema,
  listPaymentTermsQuerySchema,
  paymentTermIdParamsSchema,
  updatePaymentTermBodySchema,
  updatePaymentTermStatusBodySchema
} from "./payment-terms.schema.js";

export function registerPaymentTermsRoutes(
  app: FastifyInstance,
  controller: PaymentTermsController
): void {
  app.get(
    "/api/referentials/payment-terms",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listPaymentTermsQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/payment-terms/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: paymentTermIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/referentials/payment-terms",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createPaymentTermBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/referentials/payment-terms/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: paymentTermIdParamsSchema,
          body: updatePaymentTermBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/payment-terms/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: paymentTermIdParamsSchema,
          body: updatePaymentTermStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
