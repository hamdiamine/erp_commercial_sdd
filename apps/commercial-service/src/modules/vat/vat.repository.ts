import type { ActiveStatus, Prisma, PrismaClient } from "../../generated/prisma/index.js";

export interface VatRateRecord {
  id: string;
  tenant_id: string;
  code: string;
  taux: string;
  libelle: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface CreateVatRepoInput {
  code: string;
  taux: string;
  libelle: string;
  libelle_ar: string | null;
  created_by: string;
}

export interface UpdateVatRepoInput {
  code?: string;
  taux?: string;
  libelle?: string;
  libelle_ar?: string | null;
  updated_by: string;
  expected_version_lock?: number;
}

export interface VatRepository {
  findManyByTenant(tenantId: string, statut?: ActiveStatus): Promise<VatRateRecord[]>;
  findByIdAndTenant(tenantId: string, id: string): Promise<VatRateRecord | null>;
  findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<VatRateRecord | null>;
  countActiveReferences(tenantId: string, vatId: string): Promise<number>;
  create(tenantId: string, input: CreateVatRepoInput): Promise<VatRateRecord>;
  update(tenantId: string, id: string, input: UpdateVatRepoInput): Promise<VatRateRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<VatRateRecord | null>;
}

function mapVat(row: {
  id: string;
  tenant_id: string;
  code: string;
  taux: Prisma.Decimal;
  libelle: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}): VatRateRecord {
  return {
    ...row,
    taux: row.taux.toFixed(2)
  };
}

export class PrismaVatRepository implements VatRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(tenantId: string, statut?: ActiveStatus): Promise<VatRateRecord[]> {
    const rows = await this.prisma.vatRate.findMany({
      where: {
        tenant_id: tenantId,
        ...(statut ? { statut } : {})
      },
      orderBy: [{ taux: "asc" }, { code: "asc" }]
    });
    return rows.map(mapVat);
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<VatRateRecord | null> {
    const row = await this.prisma.vatRate.findFirst({
      where: { id, tenant_id: tenantId }
    });
    return row ? mapVat(row) : null;
  }

  async findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<VatRateRecord | null> {
    const row = await this.prisma.vatRate.findFirst({
      where: {
        tenant_id: tenantId,
        code: { equals: normalizedCode, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {})
      }
    });
    return row ? mapVat(row) : null;
  }

  async countActiveReferences(tenantId: string, vatId: string): Promise<number> {
    const [familyRefs, pricingPeriodRefs] = await Promise.all([
      this.prisma.articleFamily.count({
        where: {
          tenant_id: tenantId,
          tva_defaut_id: vatId,
          statut: "ACTIF"
        }
      }),
      this.prisma.pricingPeriod.count({
        where: {
          tenant_id: tenantId,
          tva_id: vatId,
          date_fin: null
        }
      })
    ]);
    return familyRefs + pricingPeriodRefs;
  }

  async create(tenantId: string, input: CreateVatRepoInput): Promise<VatRateRecord> {
    const created = await this.prisma.vatRate.create({
      data: {
        tenant_id: tenantId,
        code: input.code,
        taux: input.taux,
        libelle: input.libelle,
        libelle_ar: input.libelle_ar,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by
      }
    });
    return mapVat(created);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateVatRepoInput
  ): Promise<VatRateRecord | null> {
    const res = await this.prisma.vatRate.updateMany({
      where: {
        id,
        tenant_id: tenantId,
        ...(input.expected_version_lock !== undefined
          ? { version_lock: input.expected_version_lock }
          : {})
      },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.taux !== undefined ? { taux: input.taux } : {}),
        ...(input.libelle !== undefined ? { libelle: input.libelle } : {}),
        ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
        updated_by: input.updated_by,
        version_lock: { increment: 1 }
      }
    });
    if (res.count === 0) return null;
    return this.findByIdAndTenant(tenantId, id);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<VatRateRecord | null> {
    const res = await this.prisma.vatRate.updateMany({
      where: {
        id,
        tenant_id: tenantId,
        ...(expectedVersionLock !== undefined ? { version_lock: expectedVersionLock } : {})
      },
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      }
    });
    if (res.count === 0) return null;
    return this.findByIdAndTenant(tenantId, id);
  }
}
