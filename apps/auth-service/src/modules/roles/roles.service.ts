import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { AuthEventPublisher } from "../../lib/kafka.js";
import type { AuthRepository } from "../../lib/repository.js";
import type { RoleRecord } from "../../types.js";
import type {
  CreateRoleRequestBody,
  UpdateRolePermissionsRequestBody,
  UpdateRoleRequestBody
} from "./roles.schema.js";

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

export class RolesService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly eventPublisher: AuthEventPublisher
  ) {}

  async list(tenantId: string) {
    const roles = await this.repository.listRoles(tenantId);
    return {
      data: roles.map(serializeRole)
    };
  }

  async getById(tenantId: string, roleId: string) {
    const role = await this.repository.findRoleById(tenantId, roleId);
    if (!role) {
      throw new AppError(404, "NOT_FOUND", "Role not found in current tenant");
    }
    return serializeRole(role);
  }

  async create(tenantId: string, body: CreateRoleRequestBody) {
    const created = await this.repository.createRole(tenantId, body);
    return serializeRole(created);
  }

  async update(tenantId: string, roleId: string, body: UpdateRoleRequestBody) {
    const updated = await this.repository.updateRole(tenantId, roleId, body);
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Role not found in current tenant");
    }
    return serializeRole(updated);
  }

  async replacePermissions(input: {
    tenantId: string;
    actorUserId: string;
    correlationId: string;
    roleId: string;
    body: UpdateRolePermissionsRequestBody;
  }) {
    const result = await this.repository.replaceRolePermissions(
      input.tenantId,
      input.roleId,
      input.body.permission_codes
    );
    if (!result) {
      throw new AppError(404, "NOT_FOUND", "Role not found in current tenant");
    }

    if (result.affectedUserIds.length > 0) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "auth.permissions.updated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: input.tenantId,
        user_id: input.actorUserId,
        correlation_id: input.correlationId,
        payload: {
          affected_user_ids: result.affectedUserIds,
          role_id: input.roleId,
          reason: "ROLE_PERMISSIONS_CHANGED"
        }
      });
    }

    return serializeRole(result.role);
  }

  async delete(tenantId: string, roleId: string): Promise<void> {
    const deleted = await this.repository.deleteRole(tenantId, roleId);
    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Role not found in current tenant");
    }
  }
}
