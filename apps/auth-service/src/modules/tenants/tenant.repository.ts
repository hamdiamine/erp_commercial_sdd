import { Prisma, type PrismaClient } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { TenantRecord } from "../../types.js";

export interface UpdateTenantInput {
  company_name?: string | undefined;
  tax_id?: string | undefined;
  rne_number?: string | null | undefined;
  bank_rib?: string | null | undefined;
  address?: string | null | undefined;
  logo_url?: string | null | undefined;
}

export interface TenantRepository {
  findTenantById(tenantId: string): Promise<TenantRecord | null>;
  updateTenant(tenantId: string, data: UpdateTenantInput): Promise<TenantRecord | null>;
}

export class PrismaTenantRepository implements TenantRepository {
  constructor(private readonly prisma: PrismaClient) {}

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
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError(409, "CONFLICT", "A tenant with this tax_id already exists");
      }
      throw error;
    }
  }
}
