import type { FastifyRequest, preHandlerHookHandler } from "fastify";
import type { ZodTypeAny } from "zod";

export interface ValidationSchemas {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}

/**
 * Fastify preHandler middleware validating request body, params and/or query with Zod.
 */
export function validateRequest(schemas: ValidationSchemas): preHandlerHookHandler {
  return async (request: FastifyRequest) => {
    if (schemas.params) {
      request.params = schemas.params.parse(request.params);
    }
    if (schemas.query) {
      request.query = schemas.query.parse(request.query);
    }
    if (schemas.body) {
      request.body = schemas.body.parse(request.body);
    }
  };
}
