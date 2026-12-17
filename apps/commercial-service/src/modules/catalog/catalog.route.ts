import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { CatalogController } from "./catalog.controller.js";
import {
  catalogIdParamsSchema,
  catalogTreeQuerySchema,
  createFamilyBodySchema,
  createItemBodySchema,
  createSubFamilyBodySchema,
  listFamiliesQuerySchema,
  listItemsQuerySchema,
  listSubFamiliesQuerySchema,
  updateActiveStatusBodySchema,
  updateFamilyBodySchema,
  updateItemBodySchema,
  updateItemStatusBodySchema,
  updateSubFamilyBodySchema
} from "./catalog.schema.js";

export function registerCatalogRoutes(
  app: FastifyInstance,
  controller: CatalogController
): void {
  // Unified TreeView
  app.get(
    "/api/referentials/catalog/tree",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: catalogTreeQuerySchema })
      ]
    },
    controller.getTree
  );

  // Families
  app.get(
    "/api/referentials/catalog/families",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listFamiliesQuerySchema })
      ]
    },
    controller.listFamilies
  );

  app.get(
    "/api/referentials/catalog/families/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: catalogIdParamsSchema })
      ]
    },
    controller.getFamilyById
  );

  app.post(
    "/api/referentials/catalog/families",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createFamilyBodySchema })
      ]
    },
    controller.createFamily
  );

  app.patch(
    "/api/referentials/catalog/families/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: catalogIdParamsSchema,
          body: updateFamilyBodySchema
        })
      ]
    },
    controller.updateFamily
  );

  app.patch(
    "/api/referentials/catalog/families/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: catalogIdParamsSchema,
          body: updateActiveStatusBodySchema
        })
      ]
    },
    controller.updateFamilyStatus
  );

  // Sub-Families
  app.get(
    "/api/referentials/catalog/sub-families",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listSubFamiliesQuerySchema })
      ]
    },
    controller.listSubFamilies
  );

  app.get(
    "/api/referentials/catalog/sub-families/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: catalogIdParamsSchema })
      ]
    },
    controller.getSubFamilyById
  );

  app.post(
    "/api/referentials/catalog/sub-families",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createSubFamilyBodySchema })
      ]
    },
    controller.createSubFamily
  );

  app.patch(
    "/api/referentials/catalog/sub-families/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: catalogIdParamsSchema,
          body: updateSubFamilyBodySchema
        })
      ]
    },
    controller.updateSubFamily
  );

  app.patch(
    "/api/referentials/catalog/sub-families/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: catalogIdParamsSchema,
          body: updateActiveStatusBodySchema
        })
      ]
    },
    controller.updateSubFamilyStatus
  );

  // Items (Articles / Services)
  app.get(
    "/api/referentials/catalog/items",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listItemsQuerySchema })
      ]
    },
    controller.listItems
  );

  app.get(
    "/api/referentials/catalog/items/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: catalogIdParamsSchema })
      ]
    },
    controller.getItemById
  );

  app.post(
    "/api/referentials/catalog/items",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createItemBodySchema })
      ]
    },
    controller.createItem
  );

  app.patch(
    "/api/referentials/catalog/items/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: catalogIdParamsSchema,
          body: updateItemBodySchema
        })
      ]
    },
    controller.updateItem
  );

  app.patch(
    "/api/referentials/catalog/items/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: catalogIdParamsSchema,
          body: updateItemStatusBodySchema
        })
      ]
    },
    controller.updateItemStatus
  );
}
