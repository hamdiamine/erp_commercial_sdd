import crypto from "node:crypto";
import cookie from "@fastify/cookie";
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { loadAuthConfig, type AuthServiceConfig } from "./config.js";
import {
  generateOpaqueRefreshToken,
  hashPassword,
  hashRefreshToken,
  signMinimalAccessToken,
  verifyPassword
} from "./crypto.js";
import { AppError } from "./errors.js";
import { NoopAuthEventPublisher, type AuthEventPublisher } from "./events.js";
import { PrismaAuthRepository, type AuthRepository } from "./repository.js";
import {
  createFiscalYearRequestSchema,
  createRoleRequestSchema,
  createUserRequestSchema,
  loginRequestSchema,
  paginationQuerySchema,
  updateRolePermissionsRequestSchema,
  updateRoleRequestSchema,
  updateTenantRequestSchema,
  updateUserRequestSchema,
  updateUserRolesRequestSchema,
  uuidSchema
} from "./schemas.js";
import type {
  FiscalYearRecord,
  PermissionRecord,
  RoleRecord,
  TenantRecord,
  UserRecord
} from "./types.js";
import { prisma } from "./prisma.js";

export const SERVICE_NAME = "auth-service" as const;
export const REFRESH_COOKIE_NAME = "refresh_token" as const;

export interface AuthAppDeps {
  repository?: AuthRepository;
  eventPublisher?: AuthEventPublisher;
  config?: AuthServiceConfig;
}

interface TenantContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

function getHeaderString(request: FastifyRequest, name: string): string | undefined {
  const val = request.headers[name];
  if (typeof val === "string") return val;
  if (Array.isArray(val) && val.length > 0) return val[0];
  return undefined;
}

function getCorrelationId(request: FastifyRequest): string {
  const raw = getHeaderString(request, "x-correlation-id");
  const parsed = uuidSchema.safeParse(raw);
  return parsed.success ? parsed.data : crypto.randomUUID();
}

function requireTenantContext(request: FastifyRequest): TenantContext {
  const tenantRaw = getHeaderString(request, "x-tenant-id");
  const userRaw = getHeaderString(request, "x-user-id");
  const tenantParsed = uuidSchema.safeParse(tenantRaw);
  const userParsed = uuidSchema.safeParse(userRaw);

  if (!tenantParsed.success || !userParsed.success) {
    throw new AppError(401, "UNAUTHORIZED", "Missing or invalid internal authentication context");
  }

  return {
    tenantId: tenantParsed.data,
    userId: userParsed.data,
    correlationId: getCorrelationId(request)
  };
}

function parseUuidParam(raw: unknown): string {
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid UUID identifier", [
      { field: "id", reason: "Expected a valid UUID" }
    ]);
  }
  return parsed.data;
}

function setRefreshCookie(reply: FastifyReply, rawToken: string, config: AuthServiceConfig): void {
  reply.setCookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: "strict",
    path: "/api/auth",
    maxAge: config.refreshTokenTtlDays * 24 * 60 * 60
  });
}

function clearRefreshCookie(reply: FastifyReply, config: AuthServiceConfig): void {
  reply.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: "strict",
    path: "/api/auth"
  });
}

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function serializeTenant(tenant: TenantRecord) {
  return {
    id: tenant.id,
    company_name: tenant.company_name,
    tax_id: tenant.tax_id,
    rne_number: tenant.rne_number,
    bank_rib: tenant.bank_rib,
    address: tenant.address,
    logo_url: tenant.logo_url,
    default_currency: tenant.default_currency,
    status: tenant.status,
    created_at: tenant.created_at.toISOString(),
    updated_at: tenant.updated_at.toISOString()
  };
}

function serializeFiscalYear(fy: FiscalYearRecord) {
  return {
    id: fy.id,
    tenant_id: fy.tenant_id,
    label: fy.label,
    start_date: formatDateOnly(fy.start_date),
    end_date: formatDateOnly(fy.end_date),
    status: fy.status,
    is_default: fy.is_default,
    created_at: fy.created_at.toISOString(),
    updated_at: fy.updated_at.toISOString()
  };
}

function serializeUser(user: UserRecord) {
  return {
    id: user.id,
    tenant_id: user.tenant_id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    preferred_language: user.preferred_language,
    is_active: user.is_active,
    roles: user.roles,
    created_at: user.created_at.toISOString(),
    updated_at: user.updated_at.toISOString()
  };
}

function serializeRole(role: RoleRecord) {
  return {
    id: role.id,
    tenant_id: role.tenant_id,
    name: role.name,
    description: role.description,
    is_system: role.is_system,
    permissions: role.permissions,
    user_count: role.user_count,
    created_at: role.created_at.toISOString(),
    updated_at: role.updated_at.toISOString()
  };
}

function groupPermissionsByModule(permissions: PermissionRecord[]) {
  const byModule = new Map<string, { module: string; menus: PermissionRecord[]; actions: PermissionRecord[] }>();
  for (const perm of permissions) {
    let group = byModule.get(perm.module);
    if (!group) {
      group = { module: perm.module, menus: [], actions: [] };
      byModule.set(perm.module, group);
    }
    if (perm.type === "MENU") {
      group.menus.push(perm);
    } else {
      group.actions.push(perm);
    }
  }
  return { modules: Array.from(byModule.values()) };
}

export function buildApp(deps: AuthAppDeps = {}): FastifyInstance {
  const config = deps.config ?? loadAuthConfig();
  const repo = deps.repository ?? new PrismaAuthRepository(prisma);
  const publisher = deps.eventPublisher ?? new NoopAuthEventPublisher();

  const app = Fastify({
    logger: false
  });

  app.register(cookie);

  app.setErrorHandler((error, request, reply) => {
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

    return reply.status(500).send({
      code: "INTERNAL_ERROR",
      message: "Internal server error",
      correlation_id: correlationId
    });
  });

  app.get("/health", async () => {
    return {
      status: "ok",
      service: SERVICE_NAME
    };
  });

  // ==========================================================================
  // Internal endpoint (api-gateway -> auth-service)
  // ==========================================================================
  app.get<{ Params: { userId: string } }>(
    "/internal/users/:userId/permissions",
    async (request, reply) => {
      const secret = getHeaderString(request, "x-internal-secret");
      if (secret !== config.internalApiSecret) {
        throw new AppError(403, "FORBIDDEN", "Invalid internal service credentials");
      }

      const tenantRaw = getHeaderString(request, "x-tenant-id");
      const tenantParsed = uuidSchema.safeParse(tenantRaw);
      if (!tenantParsed.success) {
        throw new AppError(401, "UNAUTHORIZED", "Missing x-tenant-id header");
      }

      const userId = parseUuidParam(request.params.userId);
      const effective = await repo.getEffectivePermissions(tenantParsed.data, userId);
      if (!effective) {
        throw new AppError(404, "NOT_FOUND", "User not found in tenant");
      }

      return reply.status(200).send({
        user_id: userId,
        tenant_id: tenantParsed.data,
        is_active: effective.is_active,
        permissions: effective.permissions
      });
    }
  );

  // ==========================================================================
  // Auth endpoints
  // ==========================================================================
  app.post("/api/auth/login", async (request, reply) => {
    const correlationId = getCorrelationId(request);
    const body = loginRequestSchema.parse(request.body);
    const ipAddress = request.ip || "127.0.0.1";
    const userAgent = getHeaderString(request, "user-agent") ?? "unknown";

    const candidates = await repo.findAuthCandidatesByEmail(body.email, body.tenant_tax_id);

    if (candidates.length !== 1) {
      await publisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.user.login_failed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: null,
        user_id: null,
        correlation_id: correlationId,
        payload: {
          identifier: body.email.trim().toLowerCase(),
          reason: "INVALID_CREDENTIALS",
          ip_address: ipAddress
        }
      });
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const candidate = candidates[0]!;
    const { user, tenant } = candidate;

    if (tenant.status !== "ACTIVE") {
      await publisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.user.login_failed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: tenant.id,
        user_id: user.id,
        correlation_id: correlationId,
        payload: {
          identifier: user.email,
          reason: "TENANT_SUSPENDED",
          ip_address: ipAddress
        }
      });
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    if (!user.is_active) {
      await publisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.user.login_failed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: tenant.id,
        user_id: user.id,
        correlation_id: correlationId,
        payload: {
          identifier: user.email,
          reason: "ACCOUNT_LOCKED",
          ip_address: ipAddress
        }
      });
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const validPassword = await verifyPassword(user.password_hash, body.password);
    if (!validPassword) {
      await publisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.user.login_failed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: tenant.id,
        user_id: user.id,
        correlation_id: correlationId,
        payload: {
          identifier: user.email,
          reason: "INVALID_CREDENTIALS",
          ip_address: ipAddress
        }
      });
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const accessToken = await signMinimalAccessToken(
      {
        userId: user.id,
        tenantId: tenant.id,
        roles: user.roles.map((r) => r.name)
      },
      config.jwtSecret,
      config.jwtAccessTtlSeconds
    );

    const rawRefresh = generateOpaqueRefreshToken();
    const tokenHash = hashRefreshToken(rawRefresh);
    const familyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

    await repo.createRefreshToken({
      user_id: user.id,
      tenant_id: tenant.id,
      token_hash: tokenHash,
      family_id: familyId,
      expires_at: expiresAt
    });

    setRefreshCookie(reply, rawRefresh, config);

    await publisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "auth.user.logged_in",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: tenant.id,
      user_id: user.id,
      correlation_id: correlationId,
      payload: {
        ip_address: ipAddress,
        user_agent: userAgent
      }
    });

    return reply.status(200).send({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: config.jwtAccessTtlSeconds
    });
  });

  app.post("/api/auth/refresh", async (request, reply) => {
    const rawCookie = request.cookies[REFRESH_COOKIE_NAME];
    if (!rawCookie) {
      clearRefreshCookie(reply, config);
      throw new AppError(401, "UNAUTHORIZED", "Missing refresh token");
    }

    const tokenHash = hashRefreshToken(rawCookie);
    const stored = await repo.findRefreshTokenByHash(tokenHash);

    if (!stored) {
      clearRefreshCookie(reply, config);
      throw new AppError(401, "UNAUTHORIZED", "Invalid refresh token");
    }

    // Reuse detection: token already consumed/revoked -> revoke entire family immediately
    if (stored.revoked_at !== null) {
      await repo.revokeRefreshTokenFamily(stored.family_id);
      clearRefreshCookie(reply, config);
      throw new AppError(401, "REFRESH_TOKEN_REUSED", "Session revoked due to token reuse");
    }

    if (stored.expires_at.getTime() <= Date.now()) {
      await repo.revokeRefreshTokenByHash(tokenHash);
      clearRefreshCookie(reply, config);
      throw new AppError(401, "UNAUTHORIZED", "Refresh token expired");
    }

    const [tenant, user] = await Promise.all([
      repo.findTenantById(stored.tenant_id),
      repo.findUserById(stored.tenant_id, stored.user_id)
    ]);

    if (!tenant || tenant.status !== "ACTIVE" || !user || !user.is_active) {
      await repo.revokeRefreshTokenFamily(stored.family_id);
      clearRefreshCookie(reply, config);
      throw new AppError(401, "UNAUTHORIZED", "User or tenant is no longer active");
    }

    const nextRawRefresh = generateOpaqueRefreshToken();
    const nextHash = hashRefreshToken(nextRawRefresh);
    const nextExpiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

    await repo.rotateRefreshToken(stored.id, {
      user_id: user.id,
      tenant_id: tenant.id,
      token_hash: nextHash,
      family_id: stored.family_id,
      expires_at: nextExpiresAt
    });

    const accessToken = await signMinimalAccessToken(
      {
        userId: user.id,
        tenantId: tenant.id,
        roles: user.roles.map((r) => r.name)
      },
      config.jwtSecret,
      config.jwtAccessTtlSeconds
    );

    setRefreshCookie(reply, nextRawRefresh, config);

    return reply.status(200).send({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: config.jwtAccessTtlSeconds
    });
  });

  app.post("/api/auth/logout", async (request, reply) => {
    const rawCookie = request.cookies[REFRESH_COOKIE_NAME];
    if (rawCookie) {
      await repo.revokeRefreshTokenByHash(hashRefreshToken(rawCookie));
    }
    clearRefreshCookie(reply, config);
    return reply.status(204).send();
  });

  app.get("/api/auth/me", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const [tenant, user, effective] = await Promise.all([
      repo.findTenantById(ctx.tenantId),
      repo.findUserById(ctx.tenantId, ctx.userId),
      repo.getEffectivePermissions(ctx.tenantId, ctx.userId)
    ]);

    if (!tenant || !user || !effective || !user.is_active || tenant.status !== "ACTIVE") {
      throw new AppError(401, "UNAUTHORIZED", "Session is no longer valid");
    }

    return reply.status(200).send({
      user: serializeUser(user),
      tenant: {
        id: tenant.id,
        company_name: tenant.company_name,
        tax_id: tenant.tax_id,
        default_currency: tenant.default_currency
      },
      permissions: effective.permissions
    });
  });

  // ==========================================================================
  // Tenant endpoints
  // ==========================================================================
  app.get("/api/tenants/current", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const tenant = await repo.findTenantById(ctx.tenantId);
    if (!tenant) {
      throw new AppError(404, "NOT_FOUND", "Tenant not found");
    }
    return reply.status(200).send(serializeTenant(tenant));
  });

  app.patch("/api/tenants/current", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const body = updateTenantRequestSchema.parse(request.body);
    const updated = await repo.updateTenant(ctx.tenantId, body);
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Tenant not found");
    }
    return reply.status(200).send(serializeTenant(updated));
  });

  // ==========================================================================
  // Fiscal Years endpoints
  // ==========================================================================
  app.get("/api/fiscal-years", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const fiscalYears = await repo.listFiscalYears(ctx.tenantId);
    return reply.status(200).send({
      data: fiscalYears.map(serializeFiscalYear)
    });
  });

  app.post("/api/fiscal-years", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const body = createFiscalYearRequestSchema.parse(request.body);
    const created = await repo.createFiscalYear(ctx.tenantId, {
      label: body.label,
      start_date: new Date(`${body.start_date}T00:00:00.000Z`),
      end_date: new Date(`${body.end_date}T00:00:00.000Z`),
      is_default: body.is_default
    });
    return reply.status(201).send(serializeFiscalYear(created));
  });

  // ==========================================================================
  // Users endpoints
  // ==========================================================================
  app.get("/api/users", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const query = paginationQuerySchema.parse(request.query);
    const result = await repo.listUsers(ctx.tenantId, query);
    return reply.status(200).send({
      data: result.data.map(serializeUser),
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total
      }
    });
  });

  app.post("/api/users", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const body = createUserRequestSchema.parse(request.body);
    const passwordHash = await hashPassword(body.password);
    const created = await repo.createUser(ctx.tenantId, {
      email: body.email,
      password_hash: passwordHash,
      first_name: body.first_name,
      last_name: body.last_name,
      preferred_language: body.preferred_language,
      role_ids: body.role_ids
    });
    return reply.status(201).send(serializeUser(created));
  });

  app.patch<{ Params: { id: string } }>("/api/users/:id", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const targetUserId = parseUuidParam(request.params.id);
    const body = updateUserRequestSchema.parse(request.body);

    const existing = await repo.findUserById(ctx.tenantId, targetUserId);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "User not found in current tenant");
    }

    if (body.is_active === false) {
      if (targetUserId === ctx.userId) {
        throw new AppError(409, "SELF_DEACTIVATION_FORBIDDEN", "Cannot deactivate your own account");
      }
      const isSystemAdmin = existing.roles.some((r) => r.is_system);
      if (isSystemAdmin && existing.is_active) {
        const activeAdmins = await repo.countActiveSystemAdmins(ctx.tenantId);
        if (activeAdmins <= 1) {
          throw new AppError(
            409,
            "LAST_ADMIN_PROTECTED",
            "Cannot deactivate the last active system administrator"
          );
        }
      }
    }

    const updated = await repo.updateUser(ctx.tenantId, targetUserId, body);
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "User not found in current tenant");
    }

    if (body.is_active === false && existing.is_active) {
      await publisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.permissions.updated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          affected_user_ids: [targetUserId],
          role_id: null,
          reason: "USER_DEACTIVATED"
        }
      });
    }

    return reply.status(200).send(serializeUser(updated));
  });

  app.put<{ Params: { id: string } }>("/api/users/:id/roles", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const targetUserId = parseUuidParam(request.params.id);
    const body = updateUserRolesRequestSchema.parse(request.body);

    const existing = await repo.findUserById(ctx.tenantId, targetUserId);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "User not found in current tenant");
    }

    const hadSystemAdmin = existing.roles.some((r) => r.is_system);
    if (hadSystemAdmin && existing.is_active) {
      const tenantRoles = await repo.listRoles(ctx.tenantId);
      const systemRoleIds = new Set(tenantRoles.filter((r) => r.is_system).map((r) => r.id));
      const keepsSystemRole = body.role_ids.some((rid) => systemRoleIds.has(rid));
      if (!keepsSystemRole) {
        const activeAdmins = await repo.countActiveSystemAdmins(ctx.tenantId);
        if (activeAdmins <= 1) {
          throw new AppError(
            409,
            "LAST_ADMIN_PROTECTED",
            "Cannot remove the system administrator role from the last active admin"
          );
        }
      }
    }

    const updated = await repo.replaceUserRoles(ctx.tenantId, targetUserId, body.role_ids);
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "User not found in current tenant");
    }

    await publisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "auth.permissions.updated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        affected_user_ids: [targetUserId],
        role_id: null,
        reason: "USER_ROLES_CHANGED"
      }
    });

    return reply.status(200).send(serializeUser(updated));
  });

  // ==========================================================================
  // Permissions & Roles endpoints
  // ==========================================================================
  app.get("/api/permissions", async (request, reply) => {
    requireTenantContext(request);
    const permissions = await repo.listPermissions();
    return reply.status(200).send(groupPermissionsByModule(permissions));
  });

  app.get("/api/roles", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const roles = await repo.listRoles(ctx.tenantId);
    return reply.status(200).send({
      data: roles.map(serializeRole)
    });
  });

  app.post("/api/roles", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const body = createRoleRequestSchema.parse(request.body);
    const created = await repo.createRole(ctx.tenantId, body);
    return reply.status(201).send(serializeRole(created));
  });

  app.get<{ Params: { id: string } }>("/api/roles/:id", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const roleId = parseUuidParam(request.params.id);
    const role = await repo.findRoleById(ctx.tenantId, roleId);
    if (!role) {
      throw new AppError(404, "NOT_FOUND", "Role not found in current tenant");
    }
    return reply.status(200).send(serializeRole(role));
  });

  app.patch<{ Params: { id: string } }>("/api/roles/:id", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const roleId = parseUuidParam(request.params.id);
    const body = updateRoleRequestSchema.parse(request.body);
    const updated = await repo.updateRole(ctx.tenantId, roleId, body);
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Role not found in current tenant");
    }
    return reply.status(200).send(serializeRole(updated));
  });

  app.put<{ Params: { id: string } }>("/api/roles/:id/permissions", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const roleId = parseUuidParam(request.params.id);
    const body = updateRolePermissionsRequestSchema.parse(request.body);

    const result = await repo.replaceRolePermissions(ctx.tenantId, roleId, body.permission_codes);
    if (!result) {
      throw new AppError(404, "NOT_FOUND", "Role not found in current tenant");
    }

    if (result.affectedUserIds.length > 0) {
      await publisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.permissions.updated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          affected_user_ids: result.affectedUserIds,
          role_id: roleId,
          reason: "ROLE_PERMISSIONS_CHANGED"
        }
      });
    }

    return reply.status(200).send(serializeRole(result.role));
  });

  app.delete<{ Params: { id: string } }>("/api/roles/:id", async (request, reply) => {
    const ctx = requireTenantContext(request);
    const roleId = parseUuidParam(request.params.id);
    const deleted = await repo.deleteRole(ctx.tenantId, roleId);
    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Role not found in current tenant");
    }
    return reply.status(204).send();
  });

  return app;
}
