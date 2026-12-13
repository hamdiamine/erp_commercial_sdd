import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decodeJwt } from "jose";
import { authEventSchema, type AuthEvent } from "@repo/events";
import { buildApp } from "./app.js";
import { hashPassword } from "./lib/password.js";
import type { AuthEventPublisher } from "./lib/kafka.js";
import { InMemoryAuthRepository } from "./lib/in-memory-repository.js";

class CapturingEventPublisher implements AuthEventPublisher {
  public readonly events: AuthEvent[] = [];

  async publish(event: AuthEvent): Promise<void> {
    const parsed = authEventSchema.parse(event);
    this.events.push(parsed);
  }
}

function extractRefreshCookie(setCookieHeader: string | string[] | undefined): string {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const found = list.find((c) => c.startsWith("refresh_token="));
  if (!found) {
    throw new Error("refresh_token cookie not found in Set-Cookie header");
  }
  const firstPart = found.split(";")[0] ?? "";
  return firstPart.slice("refresh_token=".length);
}

describe("auth-service — acceptance criteria (01-tenants-auth)", () => {
  const repo = new InMemoryAuthRepository();
  const publisher = new CapturingEventPublisher();
  const app = buildApp({
    repository: repo,
    eventPublisher: publisher
  });

  let tenantAId: string;
  let tenantBId: string;
  let adminRoleAId: string;
  let adminAId: string;
  let userAId: string;
  let userBId: string;
  let roleBId: string;

  beforeAll(async () => {
    const passwordHash = await hashPassword("Secret1234!");

    const tenantA = repo.seedTenant({
      company_name: "Alpha SARL",
      tax_id: "1234567/A/M/000"
    });
    const tenantB = repo.seedTenant({
      company_name: "Beta SA",
      tax_id: "7654321/B/M/000"
    });
    tenantAId = tenantA.id;
    tenantBId = tenantB.id;

    const adminRoleA = repo.seedSystemAdminRole(tenantAId, "Administrateur");
    const adminRoleB = repo.seedSystemAdminRole(tenantBId, "Administrateur");
    adminRoleAId = adminRoleA.id;
    roleBId = adminRoleB.id;

    const adminA = repo.seedUser({
      tenant_id: tenantAId,
      email: "admin-a@alpha.tn",
      password_hash: passwordHash,
      first_name: "Admin",
      last_name: "Alpha",
      role_ids: [adminRoleA.id]
    });
    const userA = repo.seedUser({
      tenant_id: tenantAId,
      email: "user-a@alpha.tn",
      password_hash: passwordHash,
      first_name: "User",
      last_name: "Alpha",
      role_ids: []
    });
    const userB = repo.seedUser({
      tenant_id: tenantBId,
      email: "user-b@beta.tn",
      password_hash: passwordHash,
      first_name: "User",
      last_name: "Beta",
      role_ids: [adminRoleB.id]
    });

    adminAId = adminA.id;
    userAId = userA.id;
    userBId = userB.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("Scenario 1: Login réussi émet un JWT minimaliste (< 500 octets, sans permissions) + cookie HttpOnly/Secure/SameSite=Strict + événement Kafka", async () => {
    const beforeCount = publisher.events.length;
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { "user-agent": "Vitest-Agent/1.0" },
      payload: {
        email: "admin-a@alpha.tn",
        password: "Secret1234!"
      }
    });

    expect(res.statusCode).toBe(200);
    const body = res.json<{ access_token: string; token_type: string; expires_in: number }>();
    expect(body.token_type).toBe("Bearer");
    expect(body.expires_in).toBe(900);

    // Taille strictement < 500 octets
    expect(Buffer.byteLength(body.access_token, "utf-8")).toBeLessThan(500);

    // Payload strictement minimaliste sans permissions
    const decoded = decodeJwt(body.access_token);
    expect(Object.keys(decoded).sort()).toEqual(["exp", "iat", "jti", "roles", "sub", "tenant_id"]);
    expect("permissions" in decoded).toBe(false);
    expect(decoded.sub).toBe(adminAId);
    expect(decoded["tenant_id"]).toBe(tenantAId);

    // Cookie Refresh sécurisé
    const setCookie = String(res.headers["set-cookie"]);
    expect(setCookie).toContain("refresh_token=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("SameSite=Strict");

    // Événement Kafka auth.user.logged_in
    const newEvents = publisher.events.slice(beforeCount);
    expect(newEvents).toHaveLength(1);
    expect(newEvents[0]?.event_type).toBe("auth.user.logged_in");
    expect(newEvents[0]?.tenant_id).toBe(tenantAId);
    expect(newEvents[0]?.user_id).toBe(adminAId);
  });

  it("Scenario 2: Login échoué renvoie 401 générique, aucun cookie et publie auth.user.login_failed sans mot de passe", async () => {
    const beforeCount = publisher.events.length;
    const wrongPassword = "WrongPassword999!";

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        email: "admin-a@alpha.tn",
        password: wrongPassword
      }
    });

    expect(res.statusCode).toBe(401);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(res.json<{ code: string }>().code).toBe("INVALID_CREDENTIALS");

    const newEvents = publisher.events.slice(beforeCount);
    expect(newEvents).toHaveLength(1);
    const ev = newEvents[0]!;
    expect(ev.event_type).toBe("auth.user.login_failed");
    if (ev.event_type === "auth.user.login_failed") {
      expect(ev.payload.reason).toBe("INVALID_CREDENTIALS");
      expect(JSON.stringify(ev)).not.toContain(wrongPassword);
    }
  });

  it("Scenario 3: Rotation du Refresh Token et révocation de toute la famille en cas de réutilisation", async () => {
    const loginRes = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin-a@alpha.tn", password: "Secret1234!" }
    });
    expect(loginRes.statusCode).toBe(200);
    const rt1 = extractRefreshCookie(loginRes.headers["set-cookie"]);

    // Rotation valide RT1 -> RT2
    const refreshRes = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { cookie: `refresh_token=${rt1}` }
    });
    expect(refreshRes.statusCode).toBe(200);
    const rt2 = extractRefreshCookie(refreshRes.headers["set-cookie"]);
    expect(rt2).not.toBe(rt1);

    // Attaquant réutilise RT1 -> 401 + révocation de toute la famille (y compris RT2)
    const reuseRes = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { cookie: `refresh_token=${rt1}` }
    });
    expect(reuseRes.statusCode).toBe(401);
    expect(reuseRes.json<{ code: string }>().code).toBe("REFRESH_TOKEN_REUSED");

    // Utilisateur légitime tente RT2 -> rejeté en 401 car famille révoquée
    const rt2Res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { cookie: `refresh_token=${rt2}` }
    });
    expect(rt2Res.statusCode).toBe(401);
  });

  it("Scenario 4: Isolation Cross-Tenant (Tenant A ne peut ni lire ni modifier un utilisateur ou un rôle de Tenant B)", async () => {
    const adminAHeaders = {
      "x-tenant-id": tenantAId,
      "x-user-id": adminAId
    };

    // Liste utilisateurs ne contient aucun utilisateur de Tenant B
    const listRes = await app.inject({
      method: "GET",
      url: "/api/users",
      headers: adminAHeaders
    });
    expect(listRes.statusCode).toBe(200);
    const users = listRes.json<{ data: Array<{ id: string; tenant_id: string }> }>().data;
    expect(users.every((u) => u.tenant_id === tenantAId)).toBe(true);
    expect(users.some((u) => u.id === userBId)).toBe(false);

    // PATCH utilisateur de Tenant B -> 404 & utilisateur B inchangé
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/users/${userBId}`,
      headers: adminAHeaders,
      payload: { is_active: false }
    });
    expect(patchRes.statusCode).toBe(404);
    const userBStillActive = await repo.findUserById(tenantBId, userBId);
    expect(userBStillActive?.is_active).toBe(true);

    // PUT roles sur utilisateur de Tenant B avec tentative d'usurpation de tenant_id dans le body -> 404
    const putRolesRes = await app.inject({
      method: "PUT",
      url: `/api/users/${userBId}/roles`,
      headers: adminAHeaders,
      payload: {
        tenant_id: tenantBId,
        role_ids: [adminRoleAId]
      }
    });
    expect(putRolesRes.statusCode).toBe(404);
    const userBAfter = await repo.findUserById(tenantBId, userBId);
    expect(userBAfter?.roles.map((r) => r.id)).toEqual([roleBId]);

    // Accès cross-tenant sur un rôle de Tenant B -> 404
    const roleGetRes = await app.inject({
      method: "GET",
      url: `/api/roles/${roleBId}`,
      headers: adminAHeaders
    });
    expect(roleGetRes.statusCode).toBe(404);

    const roleDeleteRes = await app.inject({
      method: "DELETE",
      url: `/api/roles/${roleBId}`,
      headers: adminAHeaders
    });
    expect(roleDeleteRes.statusCode).toBe(404);
  });

  it("Scenarios 5 & 6: Rôle personnalisé dynamique, /api/auth/me exact, refus suppression rôle système (403) et rôle assigné (409)", async () => {
    const adminAHeaders = {
      "x-tenant-id": tenantAId,
      "x-user-id": adminAId
    };

    // Création rôle personnalisé
    const createRoleRes = await app.inject({
      method: "POST",
      url: "/api/roles",
      headers: adminAHeaders,
      payload: {
        name: "Facturation uniquement",
        description: "Accès facturation uniquement",
        permission_codes: ["menu:sales", "invoice:create"]
      }
    });
    expect(createRoleRes.statusCode).toBe(201);
    const customRole = createRoleRes.json<{ id: string; is_system: boolean; permissions: string[] }>();
    expect(customRole.is_system).toBe(false);
    expect(customRole.permissions).toEqual(["invoice:create", "menu:sales"]);

    // Assignation à user-a
    const assignRes = await app.inject({
      method: "PUT",
      url: `/api/users/${userAId}/roles`,
      headers: adminAHeaders,
      payload: { role_ids: [customRole.id] }
    });
    expect(assignRes.statusCode).toBe(200);

    // /api/auth/me retourne exactement ["invoice:create", "menu:sales"]
    const meRes = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: {
        "x-tenant-id": tenantAId,
        "x-user-id": userAId
      }
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json<{ permissions: string[] }>().permissions).toEqual([
      "invoice:create",
      "menu:sales"
    ]);

    // Refus suppression rôle système -> 403 Forbidden
    const delSysRes = await app.inject({
      method: "DELETE",
      url: `/api/roles/${adminRoleAId}`,
      headers: adminAHeaders
    });
    expect(delSysRes.statusCode).toBe(403);

    // Refus retrait roles:manage sur rôle système -> 403 Forbidden
    const stripSysPermRes = await app.inject({
      method: "PUT",
      url: `/api/roles/${adminRoleAId}/permissions`,
      headers: adminAHeaders,
      payload: { permission_codes: ["menu:dashboard"] }
    });
    expect(stripSysPermRes.statusCode).toBe(403);

    // Refus suppression rôle encore assigné -> 409 Conflict
    const delAssignedRes = await app.inject({
      method: "DELETE",
      url: `/api/roles/${customRole.id}`,
      headers: adminAHeaders
    });
    expect(delAssignedRes.statusCode).toBe(409);
  });

  it("Validation Tenant (RIB 20 chiffres) et bascule atomique is_default sur FiscalYear", async () => {
    const adminAHeaders = {
      "x-tenant-id": tenantAId,
      "x-user-id": adminAId
    };

    const badRibRes = await app.inject({
      method: "PATCH",
      url: "/api/tenants/current",
      headers: adminAHeaders,
      payload: { bank_rib: "12345" }
    });
    expect(badRibRes.statusCode).toBe(400);

    const goodRibRes = await app.inject({
      method: "PATCH",
      url: "/api/tenants/current",
      headers: adminAHeaders,
      payload: { bank_rib: "12345678901234567890" }
    });
    expect(goodRibRes.statusCode).toBe(200);
    expect(goodRibRes.json<{ bank_rib: string }>().bank_rib).toBe("12345678901234567890");

    const fy1Res = await app.inject({
      method: "POST",
      url: "/api/fiscal-years",
      headers: adminAHeaders,
      payload: {
        label: "2026",
        start_date: "2026-01-01",
        end_date: "2026-12-31",
        is_default: true
      }
    });
    expect(fy1Res.statusCode).toBe(201);

    const fy2Res = await app.inject({
      method: "POST",
      url: "/api/fiscal-years",
      headers: adminAHeaders,
      payload: {
        label: "2027",
        start_date: "2027-01-01",
        end_date: "2027-12-31",
        is_default: true
      }
    });
    expect(fy2Res.statusCode).toBe(201);

    const listFyRes = await app.inject({
      method: "GET",
      url: "/api/fiscal-years",
      headers: adminAHeaders
    });
    expect(listFyRes.statusCode).toBe(200);
    const fys = listFyRes.json<{ data: Array<{ label: string; is_default: boolean }> }>().data;
    expect(fys.filter((fy) => fy.is_default).map((fy) => fy.label)).toEqual(["2027"]);
  });
});
