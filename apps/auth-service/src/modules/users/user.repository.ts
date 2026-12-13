import { Prisma, type PrismaClient } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { Language, UserRecord } from "../../types.js";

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

export interface UserRepository {
  listUsers(
    tenantId: string,
    params: { page: number; limit: number; search?: string | undefined }
  ): Promise<{ data: UserRecord[]; total: number }>;
  findUserById(tenantId: string, userId: string): Promise<UserRecord | null>;
  createUser(tenantId: string, input: CreateUserInput): Promise<UserRecord>;
  updateUser(tenantId: string, userId: string, data: UpdateUserInput): Promise<UserRecord | null>;
  replaceUserRoles(tenantId: string, userId: string, roleIds: string[]): Promise<UserRecord | null>;
  countActiveSystemAdmins(tenantId: string): Promise<number>;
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

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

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
        return tx.user.create({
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
      });
      return mapUser(created);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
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
}
