import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { CustomerCategoriesController } from "./customer-categories.controller.js";
import {
  createCustomerCategoryBodySchema,
  customerCategoryIdParamsSchema,
  listCustomerCategoriesQuerySchema,
  updateCustomerCategoryBodySchema,
  updateCustomerCategoryStatusBodySchema
} from "./customer-categories.schema.js";

export function registerCustomerCategoriesRoutes(
  app: FastifyInstance,
  controller: CustomerCategoriesController
): void {
  app.get(
    "/api/referentials/customer-categories",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listCustomerCategoriesQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/customer-categories/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: customerCategoryIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/referentials/customer-categories",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createCustomerCategoryBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/referentials/customer-categories/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: customerCategoryIdParamsSchema,
          body: updateCustomerCategoryBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/customer-categories/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: customerCategoryIdParamsSchema,
          body: updateCustomerCategoryStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
