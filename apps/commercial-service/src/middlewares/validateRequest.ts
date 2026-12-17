import type { FastifyRequest, preHandlerHookHandler } from "fastify";
import type { ZodTypeAny } from "zod";

export interface ValidationSchemas {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}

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
