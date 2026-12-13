import crypto from "node:crypto";
import type { AuthServiceConfig } from "../../config.js";
import { AppError } from "../../lib/errors.js";
import { signMinimalAccessToken } from "../../lib/jwt.js";
import type { AuthEventPublisher } from "../../lib/kafka.js";
import {
  generateOpaqueRefreshToken,
  hashRefreshToken,
  verifyPassword
} from "../../lib/password.js";
import type { AuthModuleRepository } from "./auth.repository.js";
import type { TenantRepository } from "../tenants/tenant.repository.js";
import type { UserRepository } from "../users/user.repository.js";
import type { UserRecord } from "../../types.js";
import type { LoginRequestBody } from "./auth.schema.js";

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

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export class AuthService {
  constructor(
    private readonly authRepository: AuthModuleRepository,
    private readonly tenantRepository: TenantRepository,
    private readonly userRepository: UserRepository,
    private readonly eventPublisher: AuthEventPublisher,
    private readonly config: AuthServiceConfig
  ) {}

  async login(input: {
    body: LoginRequestBody;
    ipAddress: string;
    userAgent: string;
    correlationId: string;
  }): Promise<AuthSessionResult> {
    const candidates = await this.authRepository.findAuthCandidatesByEmail(
      input.body.email,
      input.body.tenant_tax_id
    );

    if (candidates.length !== 1) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.user.login_failed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: null,
        user_id: null,
        correlation_id: input.correlationId,
        payload: {
          identifier: input.body.email.trim().toLowerCase(),
          reason: "INVALID_CREDENTIALS",
          ip_address: input.ipAddress
        }
      });
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const { user, tenant } = candidates[0]!;

    if (tenant.status !== "ACTIVE") {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.user.login_failed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: tenant.id,
        user_id: user.id,
        correlation_id: input.correlationId,
        payload: {
          identifier: user.email,
          reason: "TENANT_SUSPENDED",
          ip_address: input.ipAddress
        }
      });
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    if (!user.is_active) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.user.login_failed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: tenant.id,
        user_id: user.id,
        correlation_id: input.correlationId,
        payload: {
          identifier: user.email,
          reason: "ACCOUNT_LOCKED",
          ip_address: input.ipAddress
        }
      });
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const validPassword = await verifyPassword(user.password_hash, input.body.password);
    if (!validPassword) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.user.login_failed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: tenant.id,
        user_id: user.id,
        correlation_id: input.correlationId,
        payload: {
          identifier: user.email,
          reason: "INVALID_CREDENTIALS",
          ip_address: input.ipAddress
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
      this.config.jwtSecret,
      this.config.jwtAccessTtlSeconds
    );

    const rawRefresh = generateOpaqueRefreshToken();
    const tokenHash = hashRefreshToken(rawRefresh);
    const familyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + this.config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

    await this.authRepository.createRefreshToken({
      user_id: user.id,
      tenant_id: tenant.id,
      token_hash: tokenHash,
      family_id: familyId,
      expires_at: expiresAt
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "auth.user.logged_in",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: tenant.id,
      user_id: user.id,
      correlation_id: input.correlationId,
      payload: {
        ip_address: input.ipAddress,
        user_agent: input.userAgent
      }
    });

    return {
      accessToken,
      refreshToken: rawRefresh,
      expiresIn: this.config.jwtAccessTtlSeconds
    };
  }

  async refresh(rawRefreshToken: string | undefined): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new AppError(401, "UNAUTHORIZED", "Missing refresh token");
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const stored = await this.authRepository.findRefreshTokenByHash(tokenHash);

    if (!stored) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid refresh token");
    }

    if (stored.revoked_at !== null) {
      await this.authRepository.revokeRefreshTokenFamily(stored.family_id);
      throw new AppError(401, "REFRESH_TOKEN_REUSED", "Session revoked due to token reuse");
    }

    if (stored.expires_at.getTime() <= Date.now()) {
      await this.authRepository.revokeRefreshTokenByHash(tokenHash);
      throw new AppError(401, "UNAUTHORIZED", "Refresh token expired");
    }

    const [tenant, user] = await Promise.all([
      this.tenantRepository.findTenantById(stored.tenant_id),
      this.userRepository.findUserById(stored.tenant_id, stored.user_id)
    ]);

    if (!tenant || tenant.status !== "ACTIVE" || !user || !user.is_active) {
      await this.authRepository.revokeRefreshTokenFamily(stored.family_id);
      throw new AppError(401, "UNAUTHORIZED", "User or tenant is no longer active");
    }

    const nextRawRefresh = generateOpaqueRefreshToken();
    const nextHash = hashRefreshToken(nextRawRefresh);
    const nextExpiresAt = new Date(
      Date.now() + this.config.refreshTokenTtlDays * 24 * 60 * 60 * 1000
    );

    await this.authRepository.rotateRefreshToken(stored.id, {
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
      this.config.jwtSecret,
      this.config.jwtAccessTtlSeconds
    );

    return {
      accessToken,
      refreshToken: nextRawRefresh,
      expiresIn: this.config.jwtAccessTtlSeconds
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (rawRefreshToken) {
      await this.authRepository.revokeRefreshTokenByHash(hashRefreshToken(rawRefreshToken));
    }
  }

  async getMe(tenantId: string, userId: string) {
    const [tenant, user, effective] = await Promise.all([
      this.tenantRepository.findTenantById(tenantId),
      this.userRepository.findUserById(tenantId, userId),
      this.authRepository.getEffectivePermissions(tenantId, userId)
    ]);

    if (!tenant || !user || !effective || !user.is_active || tenant.status !== "ACTIVE") {
      throw new AppError(401, "UNAUTHORIZED", "Session is no longer valid");
    }

    return {
      user: serializeUser(user),
      tenant: {
        id: tenant.id,
        company_name: tenant.company_name,
        tax_id: tenant.tax_id,
        default_currency: tenant.default_currency
      },
      permissions: effective.permissions
    };
  }

  async getInternalUserPermissions(tenantId: string, userId: string) {
    const effective = await this.authRepository.getEffectivePermissions(tenantId, userId);
    if (!effective) {
      throw new AppError(404, "NOT_FOUND", "User not found in tenant");
    }

    return {
      user_id: userId,
      tenant_id: tenantId,
      is_active: effective.is_active,
      permissions: effective.permissions
    };
  }
}
