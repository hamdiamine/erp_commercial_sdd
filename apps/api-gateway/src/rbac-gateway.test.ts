import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { authEventSchema, type AuthEvent } from "@repo/events";
import { buildApp } from "./app.js";
import { loadGatewayConfig } from "./config.js";
import { handleAuthEventForGateway } from "./kafka-consumer.js";
import { buildRbacCacheKey, InMemoryRbacCache } from "./rbac-cache.js";
import type {
  UpstreamClient,
  UpstreamForwardRequest,
  UpstreamForwardResponse
} from "./upstream.js";

async function signTestJwt(
  input: { userId: string; tenantId: string; roles: string[] },
  secret: string
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    tenant_id: input.tenantId,
    roles: input.roles
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(input.userId)
    .setJti(crypto.randomUUID())
    .setIssuedAt(now)
    .setExpirationTime(now + 900)
    .sign(key);
}

describe("api-gateway — JWT, Redis RBAC & real-time Kafka invalidation", () => {
  const config = loadGatewayConfig({
    JWT_SECRET: "test-jwt-secret-minimum-32-characters-long",
    INTERNAL_API_SECRET: "test-internal-secret"
  });

  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const userA = crypto.randomUUID();
  const adminA = crypto.randomUUID();
  const roleFacturationId = crypto.randomUUID();

  // Simulated auth-service permission store & last forwarded headers
  const userPermissions = new Map<string, { is_active: boolean; permissions: string[] }>([
    [
      `${tenantA}:${adminA}`,
      {
        is_active: true,
        permissions: [
          "roles:manage",
          "users:manage",
          "tenant:settings",
          "referentials:read",
          "parameters:manage",
          "vocabularies:manage"
        ]
      }
    ],
    [
      `${tenantA}:${userA}`,
      {
        is_active: true,
        permissions: ["menu:sales", "invoice:create", "tenant:settings", "referentials:read"]
      }
    ]
  ]);

  let lastForwardedHeaders: Record<string, string> = {};
  let lastForwardedTarget: "auth" | "commercial" | null = null;
  let permissionsFetchCount = 0;

  const rbacCache = new InMemoryRbacCache();

  const mockUpstream: UpstreamClient = {
    async fetchUserPermissions(tenantId, userId) {
      permissionsFetchCount += 1;
      return userPermissions.get(`${tenantId}:${userId}`) ?? null;
    },
    async forwardToAuthService(req: UpstreamForwardRequest): Promise<UpstreamForwardResponse> {
      lastForwardedHeaders = req.headers;
      lastForwardedTarget = "auth";

      // Simulate PUT /api/roles/{id}/permissions removing tenant:settings
      if (req.method === "PUT" && req.url === `/api/roles/${roleFacturationId}/permissions`) {
        userPermissions.set(`${tenantA}:${userA}`, {
          is_active: true,
          permissions: ["menu:sales", "invoice:create"]
        });

        const event: AuthEvent = authEventSchema.parse({
          event_id: crypto.randomUUID(),
          event_type: "auth.permissions.updated",
          event_version: 1,
          timestamp: new Date().toISOString(),
          tenant_id: tenantA,
          user_id: adminA,
          correlation_id: req.headers["x-correlation-id"] ?? crypto.randomUUID(),
          payload: {
            affected_user_ids: [userA],
            role_id: roleFacturationId,
            reason: "ROLE_PERMISSIONS_CHANGED"
          }
        });

        // Deliver event to api-gateway Kafka consumer handler
        await handleAuthEventForGateway(event, rbacCache);

        return {
          statusCode: 200,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: roleFacturationId, permissions: ["invoice:create", "menu:sales"] })
        };
      }

      return {
        statusCode: 200,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ok: true, tenant_id: req.headers["x-tenant-id"] })
      };
    },
    async forwardToCommercialService(
      req: UpstreamForwardRequest
    ): Promise<UpstreamForwardResponse> {
      lastForwardedHeaders = req.headers;
      lastForwardedTarget = "commercial";
      return {
        statusCode: 200,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: [], tenant_id: req.headers["x-tenant-id"] })
      };
    }
  };

  const app = buildApp({
    config,
    rbacCache,
    upstream: mockUpstream,
    enableRateLimit: false
  });

  let userAJwt: string;
  let adminAJwt: string;

  beforeAll(async () => {
    userAJwt = await signTestJwt(
      { userId: userA, tenantId: tenantA, roles: ["Facturation uniquement"] },
      config.jwtSecret
    );
    adminAJwt = await signTestJwt(
      { userId: adminA, tenantId: tenantA, roles: ["Administrateur"] },
      config.jwtSecret
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it("strips forged client x-tenant-id / x-user-id headers and injects verified JWT context", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/tenants/current",
      headers: {
        authorization: `Bearer ${userAJwt}`,
        "x-tenant-id": tenantB,
        "x-user-id": crypto.randomUUID()
      }
    });

    expect(res.statusCode).toBe(200);
    expect(lastForwardedHeaders["x-tenant-id"]).toBe(tenantA);
    expect(lastForwardedHeaders["x-user-id"]).toBe(userA);
    expect(lastForwardedHeaders["x-correlation-id"]).toBeDefined();
  });

  it("Scenario 5 (Gateway): blocks GET /api/users with 403 Forbidden when user lacks users:manage", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/users",
      headers: {
        authorization: `Bearer ${userAJwt}`
      }
    });

    expect(res.statusCode).toBe(403);
    expect(res.json<{ code: string }>().code).toBe("FORBIDDEN");
  });

  it("Scenario 7: real-time RBAC revocation via Kafka invalidates Redis cache and immediately returns 403", async () => {
    const cacheKey = buildRbacCacheKey(tenantA, userA);

    // 1. Hydrate Redis cache & verify userA can call PATCH /api/tenants/current
    const initialPatch = await app.inject({
      method: "PATCH",
      url: "/api/tenants/current",
      headers: { authorization: `Bearer ${userAJwt}` },
      payload: { company_name: "Alpha SARL Updated" }
    });
    expect(initialPatch.statusCode).toBe(200);
    expect(rbacCache.has(cacheKey)).toBe(true);

    // Subsequent call hits Redis cache (no additional upstream permission fetch)
    const fetchesBefore = permissionsFetchCount;
    const cachedPatch = await app.inject({
      method: "PATCH",
      url: "/api/tenants/current",
      headers: { authorization: `Bearer ${userAJwt}` },
      payload: { company_name: "Alpha SARL Cached" }
    });
    expect(cachedPatch.statusCode).toBe(200);
    expect(permissionsFetchCount).toBe(fetchesBefore);

    // 2. Admin removes tenant:settings from role -> Kafka auth.permissions.updated -> Redis DEL
    const updateRoleRes = await app.inject({
      method: "PUT",
      url: `/api/roles/${roleFacturationId}/permissions`,
      headers: { authorization: `Bearer ${adminAJwt}` },
      payload: { permission_codes: ["menu:sales", "invoice:create"] }
    });
    expect(updateRoleRes.statusCode).toBe(200);
    expect(rbacCache.has(cacheKey)).toBe(false);

    // 3. userA immediately retries PATCH /api/tenants/current with the SAME still-valid JWT -> 403 Forbidden
    const blockedRes = await app.inject({
      method: "PATCH",
      url: "/api/tenants/current",
      headers: { authorization: `Bearer ${userAJwt}` },
      payload: { company_name: "Should Be Blocked" }
    });
    expect(blockedRes.statusCode).toBe(403);
    expect(blockedRes.json<{ code: string }>().code).toBe("FORBIDDEN");
  });

  it("routes Lot 1 referentials endpoints to commercial-service with RBAC and internal headers", async () => {
    // Ensure userA has referentials:read (Scenario 7 mutated userA permissions above)
    userPermissions.set(`${tenantA}:${userA}`, {
      is_active: true,
      permissions: ["menu:sales", "invoice:create", "referentials:read"]
    });
    await rbacCache.del(buildRbacCacheKey(tenantA, userA));

    const paramId = crypto.randomUUID();

    // Readonly user can GET parameters
    const readRes = await app.inject({
      method: "GET",
      url: "/api/referentials/parameters",
      headers: { authorization: `Bearer ${userAJwt}` }
    });
    expect(readRes.statusCode).toBe(200);
    expect(lastForwardedTarget).toBe("commercial");
    expect(lastForwardedHeaders["x-tenant-id"]).toBe(tenantA);
    expect(lastForwardedHeaders["x-user-id"]).toBe(userA);

    // Readonly user is blocked (403) on PATCH parameters & POST vocabularies
    const blockedPatch = await app.inject({
      method: "PATCH",
      url: `/api/referentials/parameters/${paramId}`,
      headers: { authorization: `Bearer ${userAJwt}` },
      payload: { valeur_numerique: "1000.000" }
    });
    expect(blockedPatch.statusCode).toBe(403);

    const blockedPost = await app.inject({
      method: "POST",
      url: "/api/referentials/vocabularies",
      headers: { authorization: `Bearer ${userAJwt}` },
      payload: { type_vocabulaire_id: crypto.randomUUID(), code: "TEST", libelle_fr: "Test" }
    });
    expect(blockedPost.statusCode).toBe(403);

    // Admin with parameters:manage succeeds on PATCH
    const adminPatch = await app.inject({
      method: "PATCH",
      url: `/api/referentials/parameters/${paramId}`,
      headers: { authorization: `Bearer ${adminAJwt}` },
      payload: { valeur_numerique: "1000.000" }
    });
    expect(adminPatch.statusCode).toBe(200);
    expect(lastForwardedTarget).toBe("commercial");

    // POST /api/referentials/parameters is never exposed -> 404
    const postParam = await app.inject({
      method: "POST",
      url: "/api/referentials/parameters",
      headers: { authorization: `Bearer ${adminAJwt}` },
      payload: {}
    });
    expect(postParam.statusCode).toBe(404);
  });
});
