import { AppError } from "../../lib/errors.js";
import type { TenantRepository } from "./tenant.repository.js";
import type { TenantRecord } from "../../types.js";
import type { UpdateTenantRequestBody } from "./tenants.schema.js";

function serializeTenant(tenant: TenantRecord) {
  return {
    id: tenant.id,
    company_name: tenant.company_name,
    tax_id: tenant.tax_id,
    rne_number: tenant.rne_number,
    bank_rib: tenant.bank_rib,
    address: tenant.address,
    logo_url: tenant.logo_url,
    default_currency: tenant.default_currency,
    status: tenant.status,
    created_at: tenant.created_at.toISOString(),
    updated_at: tenant.updated_at.toISOString()
  };
}

export class TenantsService {
  constructor(private readonly repository: TenantRepository) {}

  async getCurrent(tenantId: string) {
    const tenant = await this.repository.findTenantById(tenantId);
    if (!tenant) {
      throw new AppError(404, "NOT_FOUND", "Tenant not found");
    }
    return serializeTenant(tenant);
  }

  async updateCurrent(tenantId: string, body: UpdateTenantRequestBody) {
    const updated = await this.repository.updateTenant(tenantId, body);
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Tenant not found");
    }
    return serializeTenant(updated);
  }
}
