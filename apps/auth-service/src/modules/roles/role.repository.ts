import { Prisma, type PrismaClient } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { RoleRecord } from "../../types.js";

export interface CreateRoleInput {
  name: string;
  description?: string | null | undefined;
  permission_codes: string[];
}

export interface UpdateRoleInput {
  name?: string | undefined;
  description?: string | null | undefined;
}

export interface RoleRepository {
  listRoles(tenantId: string): Promise<RoleRecord[]>;
  findRoleById(tenantId: string, roleId: string): Promise<RoleRecord | null>;
  createRole(tenantId: string, input: CreateRoleInput): Promise<RoleRecord>;
  updateRole(tenantId: string, roleId: string, data: UpdateRoleInput): Promise<RoleRecord | null>;
  replaceRolePermissions(
    tenantId: string,
    roleId: string,
    permissionCodes: string[]
  ): Promise<{ role: RoleRecord; affectedUserIds: string[] } | null>;
  deleteRole(tenantId: string, roleId: string): Promise<boolean>;
}

function mapRole(
  raw: Prisma.RoleGetPayload<{
    include: {
      role_permissions: { include: { permission: true } };
      _count: { select: { user_roles: true } };
    };
  }>
): RoleRecord {
  return {
    id: raw.id,
    tenant_id: raw.tenant_id,
    name: raw.name,
    description: raw.description,
    is_system: raw.is_system,
    permissions: raw.role_permissions.map((rp) => rp.permission.code).sort(),
    user_count: raw._count.user_roles,
    created_at: raw.created_at,
    updated_at: raw.updated_at
  };
}

export class PrismaRoleRepository implements RoleRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listRoles(tenantId: string): Promise<RoleRecord[]> {
    const roles = await this.prisma.role.findMany({
      where: { tenant_id: tenantId },
      include: {
        role_permissions: { include: { permission: true } },
        _count: { select: { user_roles: true } }
      },
      orderBy: [{ is_system: "desc" }, { name: "asc" }]
    });
    return roles.map(mapRole);
  }

  async findRoleById(tenantId: string, roleId: string): Promise<RoleRecord | null> {
    const role = await this.prisma.role.findFirst({
      where: { id: roleId, tenant_id: tenantId },
      include: {
        role_permissions: { include: { permission: true } },
        _count: { select: { user_roles: true } }
      }
    });
    return role ? mapRole(role) : null;
  }

  async createRole(tenantId: string, input: CreateRoleInput): Promise<RoleRecord> {
    const uniqueCodes = Array.from(new Set(input.permission_codes));
    const permissions =
      uniqueCodes.length > 0
        ? await this.prisma.permission.findMany({ where: { code: { in: uniqueCodes } } })
        : [];

    if (permissions.length !== uniqueCodes.length) {
      throw new AppError(400, "INVALID_PERMISSIONS", "One or more permission codes are unknown");
    }

    try {
      const created = await this.prisma.role.create({
        data: {
          tenant_id: tenantId,
          name: input.name,
          description: input.description ?? null,
          is_system: false,
          role_permissions: {
            createMany: {
              data: permissions.map((p) => ({ permission_id: p.id }))
            }
          }
        },
        include: {
          role_permissions: { include: { permission: true } },
          _count: { select: { user_roles: true } }
        }
      });
      return mapRole(created);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError(409, "CONFLICT", "A role with this name already exists in this tenant");
      }
      throw error;
    }
  }

  async updateRole(
    tenantId: string,
    roleId: string,
    data: UpdateRoleInput
  ): Promise<RoleRecord | null> {
    const existing = await this.prisma.role.findFirst({
      where: { id: roleId, tenant_id: tenantId }
    });
    if (!existing) {
      return null;
    }

    const updateData: Prisma.RoleUpdateInput = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;

    try {
      const updated = await this.prisma.role.update({
        where: { id: existing.id },
        data: updateData,
        include: {
          role_permissions: { include: { permission: true } },
          _count: { select: { user_roles: true } }
        }
      });
      return mapRole(updated);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError(409, "CONFLICT", "A role with this name already exists in this tenant");
      }
      throw error;
    }
  }

  async replaceRolePermissions(
    tenantId: string,
    roleId: string,
    permissionCodes: string[]
  ): Promise<{ role: RoleRecord; affectedUserIds: string[] } | null> {
    const existing = await this.prisma.role.findFirst({
      where: { id: roleId, tenant_id: tenantId }
    });
    if (!existing) {
      return null;
    }

    const uniqueCodes = Array.from(new Set(permissionCodes));
    if (existing.is_system && !uniqueCodes.includes("roles:manage")) {
      throw new AppError(
        403,
        "SYSTEM_ROLE_PROTECTED",
        "Cannot remove roles:manage from the system administrator role"
      );
    }

    const permissions =
      uniqueCodes.length > 0
        ? await this.prisma.permission.findMany({ where: { code: { in: uniqueCodes } } })
        : [];
    if (permissions.length !== uniqueCodes.length) {
      throw new AppError(400, "INVALID_PERMISSIONS", "One or more permission codes are unknown");
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { role_id: existing.id } });
      if (permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: permissions.map((p) => ({ role_id: existing.id, permission_id: p.id }))
        });
      }

      const [updatedRole, affectedUsers] = await Promise.all([
        tx.role.findFirstOrThrow({
          where: { id: existing.id, tenant_id: tenantId },
          include: {
            role_permissions: { include: { permission: true } },
            _count: { select: { user_roles: true } }
          }
        }),
        tx.userRole.findMany({
          where: {
            role_id: existing.id,
            user: { tenant_id: tenantId }
          },
          select: { user_id: true }
        })
      ]);

      return {
        role: mapRole(updatedRole),
        affectedUserIds: affectedUsers.map((u) => u.user_id)
      };
    });
  }

  async deleteRole(tenantId: string, roleId: string): Promise<boolean> {
    const existing = await this.prisma.role.findFirst({
      where: { id: roleId, tenant_id: tenantId },
      include: { _count: { select: { user_roles: true } } }
    });
    if (!existing) {
      return false;
    }
    if (existing.is_system) {
      throw new AppError(403, "SYSTEM_ROLE_PROTECTED", "Cannot delete a system role");
    }
    if (existing._count.user_roles > 0) {
      throw new AppError(409, "ROLE_IN_USE", "Cannot delete a role that is still assigned to users");
    }

    await this.prisma.role.delete({ where: { id: existing.id } });
    return true;
  }
}
