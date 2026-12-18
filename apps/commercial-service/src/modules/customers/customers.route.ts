import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { CustomersController } from "./customers.controller.js";
import {
  createCustomerBodySchema,
  customerIdParamsSchema,
  listCustomersQuerySchema,
  updateCustomerBodySchema,
  updateCustomerStatusBodySchema
} from "./customers.schema.js";

export function registerCustomersRoutes(
  app: FastifyInstance,
  controller: CustomersController
): void {
  app.get(
    "/api/referentials/customers",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listCustomersQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/customers/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: customerIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/referentials/customers",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createCustomerBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/referentials/customers/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: customerIdParamsSchema,
          body: updateCustomerBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/customers/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: customerIdParamsSchema,
          body: updateCustomerStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
