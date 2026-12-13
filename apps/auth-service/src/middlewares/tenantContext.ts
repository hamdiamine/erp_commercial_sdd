import crypto from "node:crypto";
import type { FastifyRequest, preHandlerHookHandler } from "fastify";
import { z } from "zod";
import { AppError } from "../lib/errors.js";

const uuidSchema = z.string().uuid();

export interface TenantContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

declare module "fastify" {
  interface FastifyRequest {
    correlationId: string;
    tenantContext?: TenantContext;
  }
}

export function getHeaderString(request: FastifyRequest, name: string): string | undefined {
  const val = request.headers[name];
  if (typeof val === "string") return val;
  if (Array.isArray(val) && val.length > 0) return val[0];
  return undefined;
}

export function getCorrelationId(request: FastifyRequest): string {
  if (request.correlationId) {
    return request.correlationId;
  }
  const raw = getHeaderString(request, "x-correlation-id");
  const parsed = uuidSchema.safeParse(raw);
  const correlationId = parsed.success ? parsed.data : crypto.randomUUID();
  request.correlationId = correlationId;
  return correlationId;
}

export const attachCorrelationId: preHandlerHookHandler = async (request) => {
  getCorrelationId(request);
};

export function extractTenantContext(request: FastifyRequest): TenantContext {
  if (request.tenantContext) {
    return request.tenantContext;
  }

  const tenantRaw = getHeaderString(request, "x-tenant-id");
  const userRaw = getHeaderString(request, "x-user-id");
  const tenantParsed = uuidSchema.safeParse(tenantRaw);
  const userParsed = uuidSchema.safeParse(userRaw);

  if (!tenantParsed.success || !userParsed.success) {
    throw new AppError(401, "UNAUTHORIZED", "Missing or invalid internal authentication context");
  }

  const ctx: TenantContext = {
    tenantId: tenantParsed.data,
    userId: userParsed.data,
    correlationId: getCorrelationId(request)
  };
  request.tenantContext = ctx;
  return ctx;
}

export const requireTenantContext: preHandlerHookHandler = async (request) => {
  extractTenantContext(request);
};

export function requireInternalGateway(expectedSecret: string): preHandlerHookHandler {
  return async (request) => {
    const secret = getHeaderString(request, "x-internal-secret");
    if (secret !== expectedSecret) {
      throw new AppError(403, "FORBIDDEN", "Invalid internal service credentials");
    }

    const tenantRaw = getHeaderString(request, "x-tenant-id");
    const tenantParsed = uuidSchema.safeParse(tenantRaw);
    if (!tenantParsed.success) {
      throw new AppError(401, "UNAUTHORIZED", "Missing x-tenant-id header");
    }
  };
}
