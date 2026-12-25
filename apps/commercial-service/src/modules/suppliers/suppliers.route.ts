import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { SuppliersController } from "./suppliers.controller.js";
import {
  createSupplierBodySchema,
  listSuppliersQuerySchema,
  supplierIdParamsSchema,
  updateSupplierBodySchema,
  updateSupplierStatusBodySchema
} from "./suppliers.schema.js";

export function registerSuppliersRoutes(
  app: FastifyInstance,
  controller: SuppliersController
): void {
  app.get(
    "/api/referentials/suppliers",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listSuppliersQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/suppliers/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: supplierIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/referentials/suppliers",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createSupplierBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/referentials/suppliers/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: supplierIdParamsSchema,
          body: updateSupplierBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/suppliers/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: supplierIdParamsSchema,
          body: updateSupplierStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );
}
