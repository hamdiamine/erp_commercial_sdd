import type { FastifyInstance } from "fastify";
import { requireTenantContext } from "../../middlewares/tenantContext.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import type { VocabulariesController } from "./vocabularies.controller.js";
import {
  associateVocabularyChildrenBodySchema,
  createVocabularyBodySchema,
  listVocabulariesQuerySchema,
  listVocabularyChildrenQuerySchema,
  updateVocabularyBodySchema,
  updateVocabularyStatusBodySchema,
  vocabularyChildParamsSchema,
  vocabularyIdParamsSchema
} from "./vocabularies.schema.js";

export function registerVocabulariesRoutes(
  app: FastifyInstance,
  controller: VocabulariesController
): void {
  app.get(
    "/api/referentials/vocabulary-types",
    {
      preHandler: [requireTenantContext]
    },
    controller.listTypes
  );

  app.get(
    "/api/referentials/vocabularies",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ query: listVocabulariesQuerySchema })
      ]
    },
    controller.list
  );

  app.get(
    "/api/referentials/vocabularies/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: vocabularyIdParamsSchema })
      ]
    },
    controller.getById
  );

  app.get(
    "/api/referentials/vocabularies/:id/children",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: vocabularyIdParamsSchema,
          query: listVocabularyChildrenQuerySchema
        })
      ]
    },
    controller.listChildren
  );

  app.post(
    "/api/referentials/vocabularies",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ body: createVocabularyBodySchema })
      ]
    },
    controller.create
  );

  app.post(
    "/api/referentials/vocabularies/:id/children",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: vocabularyIdParamsSchema,
          body: associateVocabularyChildrenBodySchema
        })
      ]
    },
    controller.associateChildren
  );

  app.patch(
    "/api/referentials/vocabularies/:id",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: vocabularyIdParamsSchema,
          body: updateVocabularyBodySchema
        })
      ]
    },
    controller.update
  );

  app.patch(
    "/api/referentials/vocabularies/:id/status",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({
          params: vocabularyIdParamsSchema,
          body: updateVocabularyStatusBodySchema
        })
      ]
    },
    controller.updateStatus
  );

  app.delete(
    "/api/referentials/vocabularies/:id/children/:childId",
    {
      preHandler: [
        requireTenantContext,
        validateRequest({ params: vocabularyChildParamsSchema })
      ]
    },
    controller.dissociateChild
  );
}
