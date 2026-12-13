import { Prisma, type PrismaClient } from "./generated/prisma/index.js";
import { AppError } from "./errors.js";
import type {
  AuthCandidate,
  FiscalYearRecord,
  Language,
  PermissionRecord,
  RefreshTokenRecord,
  RoleRecord,
  TenantRecord,
  UserRecord
} from "./types.js";

export interface UpdateTenantInput {
  company_name?: string | undefined;
  tax_id?: string | undefined;
  rne_number?: string | null | undefined;
  bank_rib?: string | null | undefined;
  address?: string | null | undefined;
  logo_url?: string | null | undefined;
}

export interface CreateFiscalYearInput {
  label: string;
  start_date: Date;
  end_date: Date;
  is_default: boolean;
}

export interface CreateUserInput {
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  preferred_language: Language;
  role_ids: string[];
}

export interface UpdateUserInput {
  first_name?: string | undefined;
  last_name?: string | undefined;
  preferred_language?: Language | undefined;
  is_active?: boolean | undefined;
}

export interface CreateRoleInput {
  name: string;
  description?: string | null | undefined;
  permission_codes: string[];
}

export interface UpdateRoleInput {
  name?: string | undefined;
  description?: string | null | undefined;
}

export interface CreateRefreshTokenInput {
  user_id: string;
  tenant_id: string;
  token_hash: string;
  family_id: string;
  expires_at: Date;
}

export interface AuthRepository {
  findAuthCandidatesByEmail(email: string, tenantTaxId?: string): Promise<AuthCandidate[]>;
  findTenantById(tenantId: string): Promise<TenantRecord | null>;
  updateTenant(tenantId: string, data: UpdateTenantInput): Promise<TenantRecord | null>;

  listFiscalYears(tenantId: string): Promise<FiscalYearRecord[]>;
  createFiscalYear(tenantId: string, input: CreateFiscalYearInput): Promise<FiscalYearRecord>;

  listUsers(
    tenantId: string,
    params: { page: number; limit: number; search?: string | undefined }
  ): Promise<{ data: UserRecord[]; total: number }>;
  findUserById(tenantId: string, userId: string): Promise<UserRecord | null>;
  createUser(tenantId: string, input: CreateUserInput): Promise<UserRecord>;
  updateUser(tenantId: string, userId: string, data: UpdateUserInput): Promise<UserRecord | null>;
  replaceUserRoles(tenantId: string, userId: string, roleIds: string[]): Promise<UserRecord | null>;
  countActiveSystemAdmins(tenantId: string): Promise<number>;

  listPermissions(): Promise<PermissionRecord[]>;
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

  getEffectivePermissions(
    tenantId: string,
    userId: string
  ): Promise<{ is_active: boolean; permissions: string[] } | null>;

  createRefreshToken(input: CreateRefreshTokenInput): Promise<RefreshTokenRecord>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  rotateRefreshToken(
    oldTokenId: string,
    nextToken: CreateRefreshTokenInput
  ): Promise<RefreshTokenRecord>;
  revokeRefreshTokenByHash(tokenHash: string): Promise<void>;
  revokeRefreshTokenFamily(familyId: string): Promise<void>;
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function mapUser(
  raw: Prisma.UserGetPayload<{ include: { user_roles: { include: { role: true } } } }>
): UserRecord {
  return {
    id: raw.id,
    tenant_id: raw.tenant_id,
    email: raw.email,
    password_hash: raw.password_hash,
    first_name: raw.first_name,
    last_name: raw.last_name,
    preferred_language: raw.preferred_language,
    is_active: raw.is_active,
    roles: raw.user_roles.map((ur) => ({
      id: ur.role.id,
      name: ur.role.name,
      is_system: ur.role.is_system
    })),
    created_at: raw.created_at,
    updated_at: raw.updated_at
  };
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

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findAuthCandidatesByEmail(email: string, tenantTaxId?: string): Promise<AuthCandidate[]> {
    const normalized = email.trim().toLowerCase();
    const users = await this.prisma.user.findMany({
      where: {
        email: normalized,
        ...(tenantTaxId !== undefined ? { tenant: { tax_id: tenantTaxId } } : {})
      },
      include: {
        tenant: true,
        user_roles: {
          include: { role: true }
        }
      }
    });

    return users.map((u) => ({
      user: mapUser(u),
      tenant: u.tenant
    }));
  }

  async findTenantById(tenantId: string): Promise<TenantRecord | null> {
    return this.prisma.tenant.findUnique({ where: { id: tenantId } });
  }

  async updateTenant(tenantId: string, data: UpdateTenantInput): Promise<TenantRecord | null> {
    const existing = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) {
      return null;
    }

    const updateData: Prisma.TenantUpdateInput = {};
    if (data.company_name !== undefined) updateData.company_name = data.company_name;
    if (data.tax_id !== undefined) updateData.tax_id = data.tax_id;
    if (data.rne_number !== undefined) updateData.rne_number = data.rne_number;
    if (data.bank_rib !== undefined) updateData.bank_rib = data.bank_rib;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.logo_url !== undefined) updateData.logo_url = data.logo_url;

    try {
      return await this.prisma.tenant.update({
        where: { id: tenantId },
        data: updateData
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new AppError(409, "CONFLICT", "A tenant with this tax_id already exists");
      }
      throw error;
    }
  }

  async listFiscalYears(tenantId: string): Promise<FiscalYearRecord[]> {
    return this.prisma.fiscalYear.findMany({
      where: { tenant_id: tenantId },
      orderBy: { start_date: "desc" }
    });
  }

  async createFiscalYear(
    tenantId: string,
    input: CreateFiscalYearInput
  ): Promise<FiscalYearRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (input.is_default) {
          await tx.fiscalYear.updateMany({
            where: { tenant_id: tenantId, is_default: true },
            data: { is_default: false }
          });
        }

        return tx.fiscalYear.create({
          data: {
            tenant_id: tenantId,
            label: input.label,
            start_date: input.start_date,
            end_date: input.end_date,
            status: "OPEN",
            is_default: input.is_default
          }
        });
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new AppError(409, "CONFLICT", "A fiscal year with this label already exists");
      }
      throw error;
    }
  }

  async listUsers(
    tenantId: string,
    params: { page: number; limit: number; search?: string | undefined }
  ): Promise<{ data: UserRecord[]; total: number }> {
    const where: Prisma.UserWhereInput = {
      tenant_id: tenantId,
      ...(params.search && params.search.length > 0
        ? {
            OR: [
              { email: { contains: params.search, mode: "insensitive" } },
              { first_name: { contains: params.search, mode: "insensitive" } },
              { last_name: { contains: params.search, mode: "insensitive" } }
            ]
          }
        : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: { user_roles: { include: { role: true } } },
        orderBy: { created_at: "desc" },
        skip: (params.page - 1) * params.limit,
        take: params.limit
      }),
      this.prisma.user.count({ where })
    ]);

    return {
      data: rows.map(mapUser),
      total
    };
  }

  async findUserById(tenantId: string, userId: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenant_id: tenantId },
      include: { user_roles: { include: { role: true } } }
    });
    return user ? mapUser(user) : null;
  }

  async createUser(tenantId: string, input: CreateUserInput): Promise<UserRecord> {
    const uniqueRoleIds = Array.from(new Set(input.role_ids));
    const tenantRoles = await this.prisma.role.findMany({
      where: { tenant_id: tenantId, id: { in: uniqueRoleIds } }
    });
    if (tenantRoles.length !== uniqueRoleIds.length) {
      throw new AppError(400, "INVALID_ROLES", "One or more role_ids do not belong to this tenant");
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            tenant_id: tenantId,
            email: input.email.trim().toLowerCase(),
            password_hash: input.password_hash,
            first_name: input.first_name,
            last_name: input.last_name,
            preferred_language: input.preferred_language,
            user_roles: {
              createMany: {
                data: uniqueRoleIds.map((role_id) => ({ role_id }))
              }
            }
          },
          include: { user_roles: { include: { role: true } } }
        });
        return user;
      });
      return mapUser(created);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new AppError(409, "CONFLICT", "A user with this email already exists in this tenant");
      }
      throw error;
    }
  }

  async updateUser(
    tenantId: string,
    userId: string,
    data: UpdateUserInput
  ): Promise<UserRecord | null> {
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, tenant_id: tenantId }
    });
    if (!existing) {
      return null;
    }

    const updateData: Prisma.UserUpdateInput = {};
    if (data.first_name !== undefined) updateData.first_name = data.first_name;
    if (data.last_name !== undefined) updateData.last_name = data.last_name;
    if (data.preferred_language !== undefined) {
      updateData.preferred_language = data.preferred_language;
    }
    if (data.is_active !== undefined) updateData.is_active = data.is_active;

    const updated = await this.prisma.user.update({
      where: { id: existing.id },
      data: updateData,
      include: { user_roles: { include: { role: true } } }
    });

    return mapUser(updated);
  }

  async replaceUserRoles(
    tenantId: string,
    userId: string,
    roleIds: string[]
  ): Promise<UserRecord | null> {
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, tenant_id: tenantId }
    });
    if (!existing) {
      return null;
    }

    const uniqueRoleIds = Array.from(new Set(roleIds));
    const tenantRoles = await this.prisma.role.findMany({
      where: { tenant_id: tenantId, id: { in: uniqueRoleIds } }
    });
    if (tenantRoles.length !== uniqueRoleIds.length) {
      throw new AppError(400, "INVALID_ROLES", "One or more role_ids do not belong to this tenant");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { user_id: existing.id } });
      await tx.userRole.createMany({
        data: uniqueRoleIds.map((role_id) => ({ user_id: existing.id, role_id }))
      });
      return tx.user.findFirstOrThrow({
        where: { id: existing.id, tenant_id: tenantId },
        include: { user_roles: { include: { role: true } } }
      });
    });

    return mapUser(updated);
  }

  async countActiveSystemAdmins(tenantId: string): Promise<number> {
    return this.prisma.user.count({
      where: {
        tenant_id: tenantId,
        is_active: true,
        user_roles: {
          some: {
            role: {
              tenant_id: tenantId,
              is_system: true
            }
          }
        }
      }
    });
  }

  async listPermissions(): Promise<PermissionRecord[]> {
    return this.prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { type: "asc" }, { code: "asc" }]
    });
  }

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
      if (isUniqueConstraintError(error)) {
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
      if (isUniqueConstraintError(error)) {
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

    const result = await this.prisma.$transaction(async (tx) => {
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

    return result;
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

  async getEffectivePermissions(
    tenantId: string,
    userId: string
  ): Promise<{ is_active: boolean; permissions: string[] } | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenant_id: tenantId },
      include: {
        user_roles: {
          include: {
            role: {
              include: {
                role_permissions: {
                  include: { permission: true }
                }
              }
            }
          }
        }
      }
    });

    if (!user) {
      return null;
    }

    const permissionSet = new Set<string>();
    for (const ur of user.user_roles) {
      if (ur.role.tenant_id !== tenantId) continue;
      for (const rp of ur.role.role_permissions) {
        permissionSet.add(rp.permission.code);
      }
    }

    return {
      is_active: user.is_active,
      permissions: Array.from(permissionSet).sort()
    };
  }

  async createRefreshToken(input: CreateRefreshTokenInput): Promise<RefreshTokenRecord> {
    return this.prisma.refreshToken.create({
      data: {
        user_id: input.user_id,
        tenant_id: input.tenant_id,
        token_hash: input.token_hash,
        family_id: input.family_id,
        expires_at: input.expires_at
      }
    });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.prisma.refreshToken.findUnique({ where: { token_hash: tokenHash } });
  }

  async rotateRefreshToken(
    oldTokenId: string,
    nextToken: CreateRefreshTokenInput
  ): Promise<RefreshTokenRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: oldTokenId },
        data: { revoked_at: new Date() }
      });

      return tx.refreshToken.create({
        data: {
          user_id: nextToken.user_id,
          tenant_id: nextToken.tenant_id,
          token_hash: nextToken.token_hash,
          family_id: nextToken.family_id,
          expires_at: nextToken.expires_at
        }
      });
    });
  }

  async revokeRefreshTokenByHash(tokenHash: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { token_hash: tokenHash, revoked_at: null },
      data: { revoked_at: new Date() }
    });
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { family_id: familyId, revoked_at: null },
      data: { revoked_at: new Date() }
    });
  }
}
