import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { AppError } from "../lib/errors.js";
import { getCorrelationId } from "./tenantContext.js";

export function errorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply
): FastifyReply {
  const correlationId = getCorrelationId(request);

  if (error instanceof AppError) {
    return reply.status(error.statusCode).send({
      code: error.code,
      message: error.message,
      correlation_id: correlationId,
      ...(error.details ? { details: error.details } : {})
    });
  }

  if (error instanceof ZodError) {
    return reply.status(400).send({
      code: "VALIDATION_ERROR",
      message: "Request validation failed",
      correlation_id: correlationId,
      details: error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        reason: issue.message
      }))
    });
  }

  console.error(`[commercial-service] Unhandled error (${correlationId}):`, error);

  return reply.status(500).send({
    code: "INTERNAL_ERROR",
    message: "Internal server error",
    correlation_id: correlationId
  });
}
