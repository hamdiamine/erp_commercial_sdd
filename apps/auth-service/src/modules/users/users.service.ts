import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { AuthEventPublisher } from "../../lib/kafka.js";
import { hashPassword } from "../../lib/password.js";
import type { RoleRepository } from "../roles/role.repository.js";
import type { UserRepository } from "./user.repository.js";
import type { UserRecord } from "../../types.js";
import type {
  CreateUserRequestBody,
  ListUsersQuery,
  UpdateUserRequestBody,
  UpdateUserRolesRequestBody
} from "./users.schema.js";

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

export class UsersService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly roleRepository: RoleRepository,
    private readonly eventPublisher: AuthEventPublisher
  ) {}

  async list(tenantId: string, query: ListUsersQuery) {
    const result = await this.userRepository.listUsers(tenantId, query);
    return {
      data: result.data.map(serializeUser),
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total
      }
    };
  }

  async create(tenantId: string, body: CreateUserRequestBody) {
    const passwordHash = await hashPassword(body.password);
    const created = await this.userRepository.createUser(tenantId, {
      email: body.email,
      password_hash: passwordHash,
      first_name: body.first_name,
      last_name: body.last_name,
      preferred_language: body.preferred_language,
      role_ids: body.role_ids
    });
    return serializeUser(created);
  }

  async update(input: {
    tenantId: string;
    actorUserId: string;
    correlationId: string;
    targetUserId: string;
    body: UpdateUserRequestBody;
  }) {
    const existing = await this.userRepository.findUserById(input.tenantId, input.targetUserId);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "User not found in current tenant");
    }

    if (input.body.is_active === false) {
      if (input.targetUserId === input.actorUserId) {
        throw new AppError(409, "SELF_DEACTIVATION_FORBIDDEN", "Cannot deactivate your own account");
      }
      const isSystemAdmin = existing.roles.some((r) => r.is_system);
      if (isSystemAdmin && existing.is_active) {
        const activeAdmins = await this.userRepository.countActiveSystemAdmins(input.tenantId);
        if (activeAdmins <= 1) {
          throw new AppError(
            409,
            "LAST_ADMIN_PROTECTED",
            "Cannot deactivate the last active system administrator"
          );
        }
      }
    }

    const updated = await this.userRepository.updateUser(
      input.tenantId,
      input.targetUserId,
      input.body
    );
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "User not found in current tenant");
    }

    if (input.body.is_active === false && existing.is_active) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.permissions.updated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: input.tenantId,
        user_id: input.actorUserId,
        correlation_id: input.correlationId,
        payload: {
          affected_user_ids: [input.targetUserId],
          role_id: null,
          reason: "USER_DEACTIVATED"
        }
      });
    }

    return serializeUser(updated);
  }

  async replaceRoles(input: {
    tenantId: string;
    actorUserId: string;
    correlationId: string;
    targetUserId: string;
    body: UpdateUserRolesRequestBody;
  }) {
    const existing = await this.userRepository.findUserById(input.tenantId, input.targetUserId);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "User not found in current tenant");
    }

    const hadSystemAdmin = existing.roles.some((r) => r.is_system);
    if (hadSystemAdmin && existing.is_active) {
      const tenantRoles = await this.roleRepository.listRoles(input.tenantId);
      const systemRoleIds = new Set(tenantRoles.filter((r) => r.is_system).map((r) => r.id));
      const keepsSystemRole = input.body.role_ids.some((rid) => systemRoleIds.has(rid));
      if (!keepsSystemRole) {
        const activeAdmins = await this.userRepository.countActiveSystemAdmins(input.tenantId);
        if (activeAdmins <= 1) {
          throw new AppError(
            409,
            "LAST_ADMIN_PROTECTED",
            "Cannot remove the system administrator role from the last active admin"
          );
        }
      }
    }

    const updated = await this.userRepository.replaceUserRoles(
      input.tenantId,
      input.targetUserId,
      input.body.role_ids
    );
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "User not found in current tenant");
    }

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "auth.permissions.updated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: input.tenantId,
      user_id: input.actorUserId,
      correlation_id: input.correlationId,
      payload: {
        affected_user_ids: [input.targetUserId],
        role_id: null,
        reason: "USER_ROLES_CHANGED"
      }
    });

    return serializeUser(updated);
  }
}
