import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { WarehousesController } from "./warehouses.controller.js";
import {
  createWarehouseBodySchema,
  listWarehousesQuerySchema,
  updateWarehouseBodySchema,
  updateWarehouseStatusBodySchema,
  warehouseIdParamsSchema
} from "./warehouses.schema.js";

export function registerWarehousesRoutes(
  app: FastifyInstance,
  controller: WarehousesController
): void {
  app.get(
    "/api/inventory/warehouses",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listWarehousesQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/inventory/warehouses/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: warehouseIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.post(
    "/api/inventory/warehouses",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createWarehouseBodySchema })
      ]
    },
    controller.create
  );

  app.patch(
    "/api/inventory/warehouses/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: warehouseIdParamsSchema,
          body: updateWarehouseBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/inventory/warehouses/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: warehouseIdParamsSchema,
          body: updateWarehouseStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );

  app.patch(
    "/api/inventory/warehouses/:id/set-default",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: warehouseIdParamsSchema })
      ]
    },
    controller.setDefault
  );
}
