import crypto from "node:crypto";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { loadGatewayConfig, type GatewayConfig } from "./config.js";
import { verifyGatewayJwt } from "./jwt.js";
import {
  buildRbacCacheKey,
  InMemoryRbacCache,
  type CachedUserPermissions,
  type RbacCache
} from "./rbac-cache.js";
import { resolveRoute } from "./route-policy.js";
import { HttpUpstreamClient, type UpstreamClient } from "./upstream.js";

export const SERVICE_NAME = "api-gateway" as const;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface GatewayAppDeps {
  config?: GatewayConfig;
  rbacCache?: RbacCache;
  upstream?: UpstreamClient;
  enableRateLimit?: boolean;
}

function getSingleHeader(request: FastifyRequest, name: string): string | undefined {
  const val = request.headers[name];
  if (typeof val === "string") return val;
  if (Array.isArray(val) && val.length > 0) return val[0];
  return undefined;
}

function sendError(
  statusCode: number,
  code: string,
  message: string,
  correlationId: string
): { statusCode: number; payload: { code: string; message: string; correlation_id: string } } {
  return {
    statusCode,
    payload: {
      code,
      message,
      correlation_id: correlationId
    }
  };
}

export function buildApp(deps: GatewayAppDeps = {}): FastifyInstance {
  const config = deps.config ?? loadGatewayConfig();
  const rbacCache = deps.rbacCache ?? new InMemoryRbacCache();
  const upstream =
    deps.upstream ??
    new HttpUpstreamClient(
      config.authServiceUrl,
      config.internalApiSecret,
      config.commercialServiceUrl
    );

  const app = Fastify({
    logger: false
  });

  app.register(cors, {
    origin: config.corsOrigin,
    credentials: true
  });

  if (deps.enableRateLimit !== false) {
    app.register(rateLimit, {
      max: 200,
      timeWindow: "1 minute"
    });
  }

  // Strip untrusted internal headers sent by external clients
  app.addHook("onRequest", async (request) => {
    delete request.headers["x-tenant-id"];
    delete request.headers["x-user-id"];
    delete request.headers["x-internal-secret"];
  });

  app.get("/health", async () => {
    return {
      status: "ok",
      service: SERVICE_NAME
    };
  });

  app.route({
    method: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    url: "/api/*",
    handler: async (request, reply) => {
      const incomingCorr = getSingleHeader(request, "x-correlation-id");
      const correlationId =
        incomingCorr && UUID_REGEX.test(incomingCorr) ? incomingCorr : crypto.randomUUID();

      const resolved = resolveRoute(request.method, request.url);
      if (!resolved) {
        const err = sendError(404, "NOT_FOUND", "Route not found", correlationId);
        return reply.status(err.statusCode).send(err.payload);
      }
      const { access, target } = resolved;

      let tenantId: string | undefined;
      let userId: string | undefined;
      let userPermissions: readonly string[] | undefined;

      if (access.kind !== "public") {
        const authHeader = getSingleHeader(request, "authorization");
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
          const err = sendError(401, "UNAUTHORIZED", "Missing Bearer token", correlationId);
          return reply.status(err.statusCode).send(err.payload);
        }

        const token = authHeader.slice("Bearer ".length).trim();
        try {
          const claims = await verifyGatewayJwt(token, config.jwtSecret);
          tenantId = claims.tenant_id;
          userId = claims.sub;
        } catch {
          const err = sendError(401, "UNAUTHORIZED", "Invalid or expired access token", correlationId);
          return reply.status(err.statusCode).send(err.payload);
        }

        const cacheKey = buildRbacCacheKey(tenantId, userId);
        let cached: CachedUserPermissions | null = await rbacCache.get(cacheKey);
        if (!cached) {
          cached = await upstream.fetchUserPermissions(tenantId, userId, correlationId);
          if (!cached) {
            const err = sendError(401, "UNAUTHORIZED", "User session invalid", correlationId);
            return reply.status(err.statusCode).send(err.payload);
          }
          await rbacCache.set(cacheKey, cached, config.rbacCacheTtlSeconds);
        }

        if (!cached.is_active) {
          const err = sendError(401, "ACCOUNT_INACTIVE", "User account is inactive", correlationId);
          return reply.status(err.statusCode).send(err.payload);
        }

        userPermissions = cached.permissions;

        if (access.kind === "permissions") {
          const allowed = access.anyOf.some((required) => cached.permissions.includes(required));
          if (!allowed) {
            const err = sendError(403, "FORBIDDEN", "Insufficient permissions", correlationId);
            return reply.status(err.statusCode).send(err.payload);
          }
        }
      }

      const forwardHeaders: Record<string, string> = {
        "x-correlation-id": correlationId
      };

      const cookieHeader = getSingleHeader(request, "cookie");
      if (cookieHeader) forwardHeaders["cookie"] = cookieHeader;

      const userAgent = getSingleHeader(request, "user-agent");
      if (userAgent) forwardHeaders["user-agent"] = userAgent;

      const contentType = getSingleHeader(request, "content-type");
      if (contentType) forwardHeaders["content-type"] = contentType;

      if (tenantId && userId) {
        forwardHeaders["x-tenant-id"] = tenantId;
        forwardHeaders["x-user-id"] = userId;
        if (userPermissions) {
          forwardHeaders["x-user-permissions"] = userPermissions.join(",");
        }
      }

      const forwardReq = {
        method: request.method,
        url: request.url,
        headers: forwardHeaders,
        body: request.body
      };

      const upstreamRes =
        target === "commercial" && upstream.forwardToCommercialService
          ? await upstream.forwardToCommercialService(forwardReq)
          : await upstream.forwardToAuthService(forwardReq);

      reply.header("x-correlation-id", correlationId);
      for (const [headerName, headerValue] of Object.entries(upstreamRes.headers)) {
        reply.header(headerName, headerValue);
      }

      if (upstreamRes.statusCode === 204 || upstreamRes.body.length === 0) {
        return reply.status(upstreamRes.statusCode).send();
      }

      if (Buffer.isBuffer(upstreamRes.body)) {
        return reply.status(upstreamRes.statusCode).send(upstreamRes.body);
      }

      const resContentType = upstreamRes.headers["content-type"];
      if (typeof resContentType === "string" && resContentType.includes("application/json")) {
        return reply.status(upstreamRes.statusCode).send(JSON.parse(upstreamRes.body));
      }

      return reply.status(upstreamRes.statusCode).send(upstreamRes.body);
    }
  });

  return app;
}
