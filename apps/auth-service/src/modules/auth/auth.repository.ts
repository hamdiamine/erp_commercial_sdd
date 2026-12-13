import type { PrismaClient } from "../../generated/prisma/index.js";
import type { AuthCandidate, RefreshTokenRecord } from "../../types.js";

export interface CreateRefreshTokenInput {
  user_id: string;
  tenant_id: string;
  token_hash: string;
  family_id: string;
  expires_at: Date;
}

export interface AuthModuleRepository {
  findAuthCandidatesByEmail(email: string, tenantTaxId?: string): Promise<AuthCandidate[]>;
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

export class PrismaAuthModuleRepository implements AuthModuleRepository {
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
      user: {
        id: u.id,
        tenant_id: u.tenant_id,
        email: u.email,
        password_hash: u.password_hash,
        first_name: u.first_name,
        last_name: u.last_name,
        preferred_language: u.preferred_language,
        is_active: u.is_active,
        roles: u.user_roles.map((ur) => ({
          id: ur.role.id,
          name: ur.role.name,
          is_system: ur.role.is_system
        })),
        created_at: u.created_at,
        updated_at: u.updated_at
      },
      tenant: u.tenant
    }));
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
