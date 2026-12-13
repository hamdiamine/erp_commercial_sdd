import crypto from "node:crypto";
import { AppError } from "./errors.js";
import { V1_PERMISSIONS_CATALOG } from "./permissions-catalog.js";
import type {
  AuthModuleRepository,
  CreateRefreshTokenInput
} from "../modules/auth/auth.repository.js";
import type {
  CreateFiscalYearInput,
  FiscalYearRepository
} from "../modules/fiscal-years/fiscal-year.repository.js";
import type { PermissionRepository } from "../modules/permissions/permission.repository.js";
import type {
  CreateRoleInput,
  RoleRepository,
  UpdateRoleInput
} from "../modules/roles/role.repository.js";
import type {
  TenantRepository,
  UpdateTenantInput
} from "../modules/tenants/tenant.repository.js";
import type {
  CreateUserInput,
  UpdateUserInput,
  UserRepository
} from "../modules/users/user.repository.js";
import type {
  AuthCandidate,
  FiscalYearRecord,
  Language,
  PermissionRecord,
  RefreshTokenRecord,
  RoleRecord,
  TenantRecord,
  TenantStatus,
  UserRecord
} from "../types.js";

interface StoredRole {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  is_system: boolean;
  permission_ids: Set<string>;
  created_at: Date;
  updated_at: Date;
}

interface StoredUser {
  id: string;
  tenant_id: string;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  preferred_language: Language;
  is_active: boolean;
  role_ids: Set<string>;
  created_at: Date;
  updated_at: Date;
}

/**
 * In-memory implementation of AuthRepository for deterministic Vitest suites.
 * Mirrors all multi-tenant, uniqueness, and RBAC constraints of auth_db.
 */
export class InMemoryAuthRepository
  implements
    AuthModuleRepository,
    TenantRepository,
    FiscalYearRepository,
    UserRepository,
    RoleRepository,
    PermissionRepository
{
  private readonly tenants = new Map<string, TenantRecord>();
  private readonly fiscalYears = new Map<string, FiscalYearRecord>();
  private readonly permissions = new Map<string, PermissionRecord>();
  private readonly roles = new Map<string, StoredRole>();
  private readonly users = new Map<string, StoredUser>();
  private readonly refreshTokens = new Map<string, RefreshTokenRecord>();

  constructor() {
    for (const def of V1_PERMISSIONS_CATALOG) {
      const id = crypto.randomUUID();
      this.permissions.set(id, { id, ...def });
    }
  }

  seedTenant(input: {
    id?: string;
    company_name: string;
    tax_id: string;
    status?: TenantStatus;
  }): TenantRecord {
    const now = new Date();
    const record: TenantRecord = {
      id: input.id ?? crypto.randomUUID(),
      company_name: input.company_name,
      tax_id: input.tax_id,
      rne_number: null,
      bank_rib: null,
      address: null,
      logo_url: null,
      default_currency: "TND",
      status: input.status ?? "ACTIVE",
      created_at: now,
      updated_at: now
    };
    this.tenants.set(record.id, record);
    return record;
  }

  seedSystemAdminRole(tenantId: string, name = "Administrateur"): RoleRecord {
    const now = new Date();
    const id = crypto.randomUUID();
    const stored: StoredRole = {
      id,
      tenant_id: tenantId,
      name,
      description: "Rôle administrateur système",
      is_system: true,
      permission_ids: new Set(this.permissions.keys()),
      created_at: now,
      updated_at: now
    };
    this.roles.set(id, stored);
    return this.toRoleRecord(stored);
  }

  seedUser(input: {
    id?: string;
    tenant_id: string;
    email: string;
    password_hash: string;
    first_name: string;
    last_name: string;
    preferred_language?: Language;
    is_active?: boolean;
    role_ids: string[];
  }): UserRecord {
    const now = new Date();
    const stored: StoredUser = {
      id: input.id ?? crypto.randomUUID(),
      tenant_id: input.tenant_id,
      email: input.email.trim().toLowerCase(),
      password_hash: input.password_hash,
      first_name: input.first_name,
      last_name: input.last_name,
      preferred_language: input.preferred_language ?? "fr",
      is_active: input.is_active ?? true,
      role_ids: new Set(input.role_ids),
      created_at: now,
      updated_at: now
    };
    this.users.set(stored.id, stored);
    return this.toUserRecord(stored);
  }

  private toRoleRecord(role: StoredRole): RoleRecord {
    let userCount = 0;
    for (const u of this.users.values()) {
      if (u.tenant_id === role.tenant_id && u.role_ids.has(role.id)) {
        userCount += 1;
      }
    }
    const permCodes: string[] = [];
    for (const pid of role.permission_ids) {
      const p = this.permissions.get(pid);
      if (p) permCodes.push(p.code);
    }
    permCodes.sort();

    return {
      id: role.id,
      tenant_id: role.tenant_id,
      name: role.name,
      description: role.description,
      is_system: role.is_system,
      permissions: permCodes,
      user_count: userCount,
      created_at: role.created_at,
      updated_at: role.updated_at
    };
  }

  private toUserRecord(user: StoredUser): UserRecord {
    const roles = Array.from(user.role_ids)
      .map((rid) => this.roles.get(rid))
      .filter((r): r is StoredRole => r !== undefined && r.tenant_id === user.tenant_id)
      .map((r) => ({ id: r.id, name: r.name, is_system: r.is_system }));

    return {
      id: user.id,
      tenant_id: user.tenant_id,
      email: user.email,
      password_hash: user.password_hash,
      first_name: user.first_name,
      last_name: user.last_name,
      preferred_language: user.preferred_language,
      is_active: user.is_active,
      roles,
      created_at: user.created_at,
      updated_at: user.updated_at
    };
  }

  async findAuthCandidatesByEmail(email: string, tenantTaxId?: string): Promise<AuthCandidate[]> {
    const normalized = email.trim().toLowerCase();
    const results: AuthCandidate[] = [];
    for (const user of this.users.values()) {
      if (user.email !== normalized) continue;
      const tenant = this.tenants.get(user.tenant_id);
      if (!tenant) continue;
      if (tenantTaxId !== undefined && tenant.tax_id !== tenantTaxId) continue;
      results.push({ user: this.toUserRecord(user), tenant });
    }
    return results;
  }

  async findTenantById(tenantId: string): Promise<TenantRecord | null> {
    return this.tenants.get(tenantId) ?? null;
  }

  async updateTenant(tenantId: string, data: UpdateTenantInput): Promise<TenantRecord | null> {
    const existing = this.tenants.get(tenantId);
    if (!existing) return null;

    if (data.tax_id !== undefined && data.tax_id !== existing.tax_id) {
      for (const t of this.tenants.values()) {
        if (t.id !== tenantId && t.tax_id === data.tax_id) {
          throw new AppError(409, "CONFLICT", "A tenant with this tax_id already exists");
        }
      }
    }

    const updated: TenantRecord = {
      ...existing,
      company_name: data.company_name ?? existing.company_name,
      tax_id: data.tax_id ?? existing.tax_id,
      rne_number: data.rne_number !== undefined ? data.rne_number : existing.rne_number,
      bank_rib: data.bank_rib !== undefined ? data.bank_rib : existing.bank_rib,
      address: data.address !== undefined ? data.address : existing.address,
      logo_url: data.logo_url !== undefined ? data.logo_url : existing.logo_url,
      updated_at: new Date()
    };
    this.tenants.set(tenantId, updated);
    return updated;
  }

  async listFiscalYears(tenantId: string): Promise<FiscalYearRecord[]> {
    return Array.from(this.fiscalYears.values())
      .filter((fy) => fy.tenant_id === tenantId)
      .sort((a, b) => b.start_date.getTime() - a.start_date.getTime());
  }

  async createFiscalYear(
    tenantId: string,
    input: CreateFiscalYearInput
  ): Promise<FiscalYearRecord> {
    for (const fy of this.fiscalYears.values()) {
      if (fy.tenant_id === tenantId && fy.label === input.label) {
        throw new AppError(409, "CONFLICT", "A fiscal year with this label already exists");
      }
    }

    if (input.is_default) {
      for (const fy of this.fiscalYears.values()) {
        if (fy.tenant_id === tenantId && fy.is_default) {
          fy.is_default = false;
          fy.updated_at = new Date();
        }
      }
    }

    const now = new Date();
    const record: FiscalYearRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      label: input.label,
      start_date: input.start_date,
      end_date: input.end_date,
      status: "OPEN",
      is_default: input.is_default,
      created_at: now,
      updated_at: now
    };
    this.fiscalYears.set(record.id, record);
    return record;
  }

  async listUsers(
    tenantId: string,
    params: { page: number; limit: number; search?: string | undefined }
  ): Promise<{ data: UserRecord[]; total: number }> {
    const q = params.search?.toLowerCase();
    const filtered = Array.from(this.users.values())
      .filter((u) => u.tenant_id === tenantId)
      .filter((u) => {
        if (!q) return true;
        return (
          u.email.toLowerCase().includes(q) ||
          u.first_name.toLowerCase().includes(q) ||
          u.last_name.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());

    const start = (params.page - 1) * params.limit;
    const pageItems = filtered.slice(start, start + params.limit).map((u) => this.toUserRecord(u));
    return { data: pageItems, total: filtered.length };
  }

  async findUserById(tenantId: string, userId: string): Promise<UserRecord | null> {
    const user = this.users.get(userId);
    if (!user || user.tenant_id !== tenantId) return null;
    return this.toUserRecord(user);
  }

  async createUser(tenantId: string, input: CreateUserInput): Promise<UserRecord> {
    const normalizedEmail = input.email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.tenant_id === tenantId && u.email === normalizedEmail) {
        throw new AppError(409, "CONFLICT", "A user with this email already exists in this tenant");
      }
    }

    const uniqueRoleIds = Array.from(new Set(input.role_ids));
    for (const rid of uniqueRoleIds) {
      const role = this.roles.get(rid);
      if (!role || role.tenant_id !== tenantId) {
        throw new AppError(
          400,
          "INVALID_ROLES",
          "One or more role_ids do not belong to this tenant"
        );
      }
    }

    return this.seedUser({
      tenant_id: tenantId,
      email: normalizedEmail,
      password_hash: input.password_hash,
      first_name: input.first_name,
      last_name: input.last_name,
      preferred_language: input.preferred_language,
      role_ids: uniqueRoleIds
    });
  }

  async updateUser(
    tenantId: string,
    userId: string,
    data: UpdateUserInput
  ): Promise<UserRecord | null> {
    const user = this.users.get(userId);
    if (!user || user.tenant_id !== tenantId) return null;

    if (data.first_name !== undefined) user.first_name = data.first_name;
    if (data.last_name !== undefined) user.last_name = data.last_name;
    if (data.preferred_language !== undefined) user.preferred_language = data.preferred_language;
    if (data.is_active !== undefined) user.is_active = data.is_active;
    user.updated_at = new Date();
    return this.toUserRecord(user);
  }

  async replaceUserRoles(
    tenantId: string,
    userId: string,
    roleIds: string[]
  ): Promise<UserRecord | null> {
    const user = this.users.get(userId);
    if (!user || user.tenant_id !== tenantId) return null;

    const uniqueRoleIds = Array.from(new Set(roleIds));
    for (const rid of uniqueRoleIds) {
      const role = this.roles.get(rid);
      if (!role || role.tenant_id !== tenantId) {
        throw new AppError(
          400,
          "INVALID_ROLES",
          "One or more role_ids do not belong to this tenant"
        );
      }
    }

    user.role_ids = new Set(uniqueRoleIds);
    user.updated_at = new Date();
    return this.toUserRecord(user);
  }

  async countActiveSystemAdmins(tenantId: string): Promise<number> {
    let count = 0;
    for (const user of this.users.values()) {
      if (user.tenant_id !== tenantId || !user.is_active) continue;
      for (const rid of user.role_ids) {
        const role = this.roles.get(rid);
        if (role && role.tenant_id === tenantId && role.is_system) {
          count += 1;
          break;
        }
      }
    }
    return count;
  }

  async listPermissions(): Promise<PermissionRecord[]> {
    return Array.from(this.permissions.values()).sort((a, b) => {
      if (a.module !== b.module) return a.module.localeCompare(b.module);
      if (a.type !== b.type) return a.type.localeCompare(b.type);
      return a.code.localeCompare(b.code);
    });
  }

  async listRoles(tenantId: string): Promise<RoleRecord[]> {
    return Array.from(this.roles.values())
      .filter((r) => r.tenant_id === tenantId)
      .sort((a, b) => Number(b.is_system) - Number(a.is_system) || a.name.localeCompare(b.name))
      .map((r) => this.toRoleRecord(r));
  }

  async findRoleById(tenantId: string, roleId: string): Promise<RoleRecord | null> {
    const role = this.roles.get(roleId);
    if (!role || role.tenant_id !== tenantId) return null;
    return this.toRoleRecord(role);
  }

  private resolvePermissionIds(codes: string[]): Set<string> {
    const byCode = new Map<string, string>();
    for (const p of this.permissions.values()) {
      byCode.set(p.code, p.id);
    }
    const ids = new Set<string>();
    for (const code of codes) {
      const id = byCode.get(code);
      if (!id) {
        throw new AppError(400, "INVALID_PERMISSIONS", `Unknown permission code: ${code}`);
      }
      ids.add(id);
    }
    return ids;
  }

  async createRole(tenantId: string, input: CreateRoleInput): Promise<RoleRecord> {
    for (const r of this.roles.values()) {
      if (r.tenant_id === tenantId && r.name === input.name) {
        throw new AppError(409, "CONFLICT", "A role with this name already exists in this tenant");
      }
    }

    const permIds = this.resolvePermissionIds(input.permission_codes);
    const now = new Date();
    const stored: StoredRole = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      name: input.name,
      description: input.description ?? null,
      is_system: false,
      permission_ids: permIds,
      created_at: now,
      updated_at: now
    };
    this.roles.set(stored.id, stored);
    return this.toRoleRecord(stored);
  }

  async updateRole(
    tenantId: string,
    roleId: string,
    data: UpdateRoleInput
  ): Promise<RoleRecord | null> {
    const role = this.roles.get(roleId);
    if (!role || role.tenant_id !== tenantId) return null;

    if (data.name !== undefined && data.name !== role.name) {
      for (const r of this.roles.values()) {
        if (r.tenant_id === tenantId && r.id !== roleId && r.name === data.name) {
          throw new AppError(409, "CONFLICT", "A role with this name already exists in this tenant");
        }
      }
      role.name = data.name;
    }
    if (data.description !== undefined) role.description = data.description;
    role.updated_at = new Date();
    return this.toRoleRecord(role);
  }

  async replaceRolePermissions(
    tenantId: string,
    roleId: string,
    permissionCodes: string[]
  ): Promise<{ role: RoleRecord; affectedUserIds: string[] } | null> {
    const role = this.roles.get(roleId);
    if (!role || role.tenant_id !== tenantId) return null;

    const uniqueCodes = Array.from(new Set(permissionCodes));
    if (role.is_system && !uniqueCodes.includes("roles:manage")) {
      throw new AppError(
        403,
        "SYSTEM_ROLE_PROTECTED",
        "Cannot remove roles:manage from the system administrator role"
      );
    }

    role.permission_ids = this.resolvePermissionIds(uniqueCodes);
    role.updated_at = new Date();

    const affectedUserIds: string[] = [];
    for (const user of this.users.values()) {
      if (user.tenant_id === tenantId && user.role_ids.has(role.id)) {
        affectedUserIds.push(user.id);
      }
    }

    return { role: this.toRoleRecord(role), affectedUserIds };
  }

  async deleteRole(tenantId: string, roleId: string): Promise<boolean> {
    const role = this.roles.get(roleId);
    if (!role || role.tenant_id !== tenantId) return false;

    if (role.is_system) {
      throw new AppError(403, "SYSTEM_ROLE_PROTECTED", "Cannot delete a system role");
    }

    for (const user of this.users.values()) {
      if (user.tenant_id === tenantId && user.role_ids.has(role.id)) {
        throw new AppError(409, "ROLE_IN_USE", "Cannot delete a role that is still assigned to users");
      }
    }

    this.roles.delete(role.id);
    return true;
  }

  async getEffectivePermissions(
    tenantId: string,
    userId: string
  ): Promise<{ is_active: boolean; permissions: string[] } | null> {
    const user = this.users.get(userId);
    if (!user || user.tenant_id !== tenantId) return null;

    const codes = new Set<string>();
    for (const rid of user.role_ids) {
      const role = this.roles.get(rid);
      if (!role || role.tenant_id !== tenantId) continue;
      for (const pid of role.permission_ids) {
        const perm = this.permissions.get(pid);
        if (perm) codes.add(perm.code);
      }
    }

    return {
      is_active: user.is_active,
      permissions: Array.from(codes).sort()
    };
  }

  async createRefreshToken(input: CreateRefreshTokenInput): Promise<RefreshTokenRecord> {
    const record: RefreshTokenRecord = {
      id: crypto.randomUUID(),
      user_id: input.user_id,
      tenant_id: input.tenant_id,
      token_hash: input.token_hash,
      family_id: input.family_id,
      expires_at: input.expires_at,
      revoked_at: null,
      created_at: new Date()
    };
    this.refreshTokens.set(record.id, record);
    return record;
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const rt of this.refreshTokens.values()) {
      if (rt.token_hash === tokenHash) return rt;
    }
    return null;
  }

  async rotateRefreshToken(
    oldTokenId: string,
    nextToken: CreateRefreshTokenInput
  ): Promise<RefreshTokenRecord> {
    const old = this.refreshTokens.get(oldTokenId);
    if (old) {
      old.revoked_at = new Date();
    }
    return this.createRefreshToken(nextToken);
  }

  async revokeRefreshTokenByHash(tokenHash: string): Promise<void> {
    for (const rt of this.refreshTokens.values()) {
      if (rt.token_hash === tokenHash && rt.revoked_at === null) {
        rt.revoked_at = new Date();
      }
    }
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    for (const rt of this.refreshTokens.values()) {
      if (rt.family_id === familyId && rt.revoked_at === null) {
        rt.revoked_at = new Date();
      }
    }
  }
}
