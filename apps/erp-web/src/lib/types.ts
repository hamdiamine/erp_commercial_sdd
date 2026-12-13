export interface ApiErrorResponse {
  code: string;
  message: string;
  correlation_id?: string;
  details?: Array<{ field: string; reason: string }>;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
}

export interface TenantDto {
  id: string;
  company_name: string;
  tax_id: string;
  rne_number: string | null;
  bank_rib: string | null;
  address: string | null;
  logo_url: string | null;
  default_currency: string;
  status: "ACTIVE" | "SUSPENDED";
  created_at: string;
  updated_at: string;
}

export interface TenantSummaryDto {
  id: string;
  company_name: string;
  tax_id: string;
  default_currency: string;
}

export interface FiscalYearDto {
  id: string;
  tenant_id: string;
  label: string;
  start_date: string;
  end_date: string;
  status: "OPEN" | "CLOSED";
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface RoleSummaryDto {
  id: string;
  name: string;
  is_system: boolean;
}

export interface RoleDto extends RoleSummaryDto {
  tenant_id: string;
  description: string | null;
  permissions: string[];
  user_count: number;
  created_at: string;
  updated_at: string;
}

export interface PermissionDto {
  id: string;
  code: string;
  type: "MENU" | "ACTION";
  module: string;
  label_key: string;
}

export interface PermissionsModuleGroupDto {
  module: string;
  menus: PermissionDto[];
  actions: PermissionDto[];
}

export interface PermissionsCatalogResponse {
  modules: PermissionsModuleGroupDto[];
}

export interface UserDto {
  id: string;
  tenant_id: string;
  email: string;
  first_name: string;
  last_name: string;
  preferred_language: "fr" | "ar";
  is_active: boolean;
  roles: RoleSummaryDto[];
  created_at: string;
  updated_at: string;
}

export interface MeResponse {
  user: UserDto;
  tenant: TenantSummaryDto;
  permissions: string[];
}

export interface PaginatedUsersResponse {
  data: UserDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
  };
}
