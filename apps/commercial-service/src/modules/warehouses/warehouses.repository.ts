import type {
  ActiveStatus,
  Prisma,
  PrismaClient,
  WarehouseType
} from "../../generated/prisma/index.js";

export interface WarehouseRecord {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  adresse: string | null;
  type_depot: WarehouseType;
  est_defaut: boolean;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface ListWarehousesFilter {
  statut?: ActiveStatus;
  type_depot?: WarehouseType;
  search?: string;
}

export interface CreateWarehouseRepoInput {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  adresse: string | null;
  type_depot: WarehouseType;
  est_defaut: boolean;
  created_by: string;
}

export interface UpdateWarehouseRepoInput {
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  adresse?: string | null;
  type_depot?: WarehouseType;
  updated_by: string;
  expected_version_lock?: number;
}

export interface WarehousesRepository {
  findManyByTenant(tenantId: string, filter: ListWarehousesFilter): Promise<WarehouseRecord[]>;
  findById(tenantId: string, id: string): Promise<WarehouseRecord | null>;
  findByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<WarehouseRecord | null>;
  findDefaultByTenant(tenantId: string): Promise<WarehouseRecord | null>;
  hasNonZeroStock(tenantId: string, depotId: string): Promise<boolean>;
  create(tenantId: string, input: CreateWarehouseRepoInput): Promise<WarehouseRecord>;
  update(
    tenantId: string,
    id: string,
    input: UpdateWarehouseRepoInput
  ): Promise<WarehouseRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<WarehouseRecord | null>;
  setDefaultAtomically(
    tenantId: string,
    id: string,
    updatedBy: string
  ): Promise<WarehouseRecord | null>;
}

function mapWarehouse(row: Prisma.WarehouseGetPayload<object>): WarehouseRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code: row.code,
    libelle_fr: row.libelle_fr,
    libelle_ar: row.libelle_ar,
    adresse: row.adresse,
    type_depot: row.type_depot,
    est_defaut: row.est_defaut,
    statut: row.statut,
    version_lock: row.version_lock,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export class PrismaWarehousesRepository implements WarehousesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(
    tenantId: string,
    filter: ListWarehousesFilter
  ): Promise<WarehouseRecord[]> {
    const where: Prisma.WarehouseWhereInput = {
      tenant_id: tenantId,
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(filter.type_depot ? { type_depot: filter.type_depot } : {})
    };
    if (filter.search) {
      where.OR = [
        { code: { contains: filter.search, mode: "insensitive" } },
        { libelle_fr: { contains: filter.search, mode: "insensitive" } },
        { libelle_ar: { contains: filter.search, mode: "insensitive" } }
      ];
    }

    const rows = await this.prisma.warehouse.findMany({
      where,
      orderBy: [{ est_defaut: "desc" }, { code: "asc" }]
    });
    return rows.map(mapWarehouse);
  }

  async findById(tenantId: string, id: string): Promise<WarehouseRecord | null> {
    const row = await this.prisma.warehouse.findFirst({
      where: { tenant_id: tenantId, id }
    });
    return row ? mapWarehouse(row) : null;
  }

  async findByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<WarehouseRecord | null> {
    const row = await this.prisma.warehouse.findFirst({
      where: {
        tenant_id: tenantId,
        code: normalizedCode,
        ...(excludeId ? { id: { not: excludeId } } : {})
      }
    });
    return row ? mapWarehouse(row) : null;
  }

  async findDefaultByTenant(tenantId: string): Promise<WarehouseRecord | null> {
    const row = await this.prisma.warehouse.findFirst({
      where: { tenant_id: tenantId, est_defaut: true }
    });
    return row ? mapWarehouse(row) : null;
  }

  async hasNonZeroStock(tenantId: string, depotId: string): Promise<boolean> {
    const row = await this.prisma.stockLevel.findFirst({
      where: {
        tenant_id: tenantId,
        depot_id: depotId,
        OR: [
          { qte_physique: { not: "0.000" } },
          { qte_reservee: { not: "0.000" } }
        ]
      },
      select: { id: true }
    });
    return row !== null;
  }

  async create(tenantId: string, input: CreateWarehouseRepoInput): Promise<WarehouseRecord> {
    const row = await this.prisma.$transaction(async (tx) => {
      if (input.est_defaut) {
        await tx.warehouse.updateMany({
          where: { tenant_id: tenantId, est_defaut: true },
          data: {
            est_defaut: false,
            updated_by: input.created_by,
            version_lock: { increment: 1 }
          }
        });
      }
      return tx.warehouse.create({
        data: {
          tenant_id: tenantId,
          code: input.code,
          libelle_fr: input.libelle_fr,
          libelle_ar: input.libelle_ar,
          adresse: input.adresse,
          type_depot: input.type_depot,
          est_defaut: input.est_defaut,
          statut: "ACTIF",
          created_by: input.created_by,
          updated_by: input.created_by
        }
      });
    });

    return mapWarehouse(row);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateWarehouseRepoInput
  ): Promise<WarehouseRecord | null> {
    const data: Prisma.WarehouseUncheckedUpdateManyInput = {
      updated_by: input.updated_by,
      version_lock: { increment: 1 }
    };
    if (input.code !== undefined) data.code = input.code;
    if (input.libelle_fr !== undefined) data.libelle_fr = input.libelle_fr;
    if (input.libelle_ar !== undefined) data.libelle_ar = input.libelle_ar;
    if (input.adresse !== undefined) data.adresse = input.adresse;
    if (input.type_depot !== undefined) data.type_depot = input.type_depot;

    const updated = await this.prisma.warehouse.updateMany({
      where: {
        tenant_id: tenantId,
        id,
        ...(input.expected_version_lock !== undefined
          ? { version_lock: input.expected_version_lock }
          : {})
      },
      data
    });

    if (updated.count === 0) return null;
    return this.findById(tenantId, id);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<WarehouseRecord | null> {
    const updated = await this.prisma.warehouse.updateMany({
      where: {
        tenant_id: tenantId,
        id,
        ...(expectedVersionLock !== undefined ? { version_lock: expectedVersionLock } : {})
      },
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      }
    });

    if (updated.count === 0) return null;
    return this.findById(tenantId, id);
  }

  async setDefaultAtomically(
    tenantId: string,
    id: string,
    updatedBy: string
  ): Promise<WarehouseRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.warehouse.findFirst({
        where: { tenant_id: tenantId, id }
      });
      if (!target) return null;

      await tx.warehouse.updateMany({
        where: {
          tenant_id: tenantId,
          est_defaut: true,
          id: { not: id }
        },
        data: {
          est_defaut: false,
          updated_by: updatedBy,
          version_lock: { increment: 1 }
        }
      });

      const updated = await tx.warehouse.update({
        where: { id },
        data: {
          est_defaut: true,
          updated_by: updatedBy,
          version_lock: { increment: 1 }
        }
      });

      return mapWarehouse(updated);
    });
  }
}
