export type TenantStatus = "ACTIVE" | "SUSPENDED";
export type FiscalYearStatus = "OPEN" | "CLOSED";
export type Language = "fr" | "ar";
export type PermissionType = "MENU" | "ACTION";

export interface TenantRecord {
  id: string;
  company_name: string;
  tax_id: string;
  rne_number: string | null;
  bank_rib: string | null;
  address: string | null;
  logo_url: string | null;
  default_currency: string;
  status: TenantStatus;
  created_at: Date;
  updated_at: Date;
}

export interface FiscalYearRecord {
  id: string;
  tenant_id: string;
  label: string;
  start_date: Date;
  end_date: Date;
  status: FiscalYearStatus;
  is_default: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface PermissionRecord {
  id: string;
  code: string;
  type: PermissionType;
  module: string;
  label_key: string;
}

export interface RoleSummaryDto {
  id: string;
  name: string;
  is_system: boolean;
}

export interface RoleRecord {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  is_system: boolean;
  permissions: string[];
  user_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface UserRecord {
  id: string;
  tenant_id: string;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  preferred_language: Language;
  is_active: boolean;
  roles: RoleSummaryDto[];
  created_at: Date;
  updated_at: Date;
}

export interface RefreshTokenRecord {
  id: string;
  user_id: string;
  tenant_id: string;
  token_hash: string;
  family_id: string;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}

export interface AuthCandidate {
  user: UserRecord;
  tenant: TenantRecord;
}
