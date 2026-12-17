import type { ActiveStatus, Prisma, PrismaClient } from "../../generated/prisma/index.js";

export interface SectorEntityTypeSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface EntityTypeVocabularyRecord extends SectorEntityTypeSummary {
  statut: ActiveStatus;
  vocabulary_type_code: string;
}

export interface SectorZoneRecord {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_entite_id: string;
  type_entite: SectorEntityTypeSummary;
  parent_id: string | null;
  path: string;
  responsable_user_id: string | null;
  statut: ActiveStatus;
  description: string | null;
  children_count: number;
  is_referenced: boolean;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface ListSectorsFilter {
  type_entite_id?: string;
  statut?: ActiveStatus;
  search?: string;
  ancestor_path?: string;
}

export interface CreateSectorInput {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_entite_id: string;
  parent_id: string | null;
  path: string;
  responsable_user_id: string | null;
  description: string | null;
  created_by: string;
}

export interface SectorPathUpdate {
  old_path: string;
  new_path: string;
}

export interface UpdateSectorInput {
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  type_entite_id?: string;
  parent_id?: string | null;
  path_update?: SectorPathUpdate;
  responsable_user_id?: string | null;
  description?: string | null;
  updated_by: string;
  expected_version_lock?: number;
}

export interface SectorsRepository {
  findEntityTypeVocabulary(
    tenantId: string,
    vocabularyId: string
  ): Promise<EntityTypeVocabularyRecord | null>;
  findManyByTenant(tenantId: string, filter?: ListSectorsFilter): Promise<SectorZoneRecord[]>;
  findByIdAndTenant(tenantId: string, id: string): Promise<SectorZoneRecord | null>;
  findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<SectorZoneRecord | null>;
  isReferenced(tenantId: string, id: string): Promise<boolean>;
  create(tenantId: string, input: CreateSectorInput): Promise<SectorZoneRecord>;
  update(tenantId: string, id: string, input: UpdateSectorInput): Promise<SectorZoneRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<SectorZoneRecord | null>;
}

const SECTOR_SELECT = {
  id: true,
  tenant_id: true,
  code: true,
  libelle_fr: true,
  libelle_ar: true,
  type_entite_id: true,
  type_entite: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true
    }
  },
  parent_id: true,
  path: true,
  responsable_user_id: true,
  statut: true,
  description: true,
  version_lock: true,
  created_at: true,
  updated_at: true,
  _count: {
    select: {
      children: true
    }
  }
} as const;

type PrismaSectorWithRelations = Prisma.SectorZoneGetPayload<{
  select: typeof SECTOR_SELECT;
}>;

function mapRecord(row: PrismaSectorWithRelations): SectorZoneRecord {
  const childrenCount = row._count.children;
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code: row.code,
    libelle_fr: row.libelle_fr,
    libelle_ar: row.libelle_ar,
    type_entite_id: row.type_entite_id,
    type_entite: {
      id: row.type_entite.id,
      code: row.type_entite.code,
      libelle_fr: row.type_entite.libelle_fr,
      libelle_ar: row.type_entite.libelle_ar
    },
    parent_id: row.parent_id,
    path: row.path,
    responsable_user_id: row.responsable_user_id,
    statut: row.statut,
    description: row.description,
    children_count: childrenCount,
    is_referenced: childrenCount > 0,
    version_lock: row.version_lock,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export class PrismaSectorsRepository implements SectorsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findEntityTypeVocabulary(
    tenantId: string,
    vocabularyId: string
  ): Promise<EntityTypeVocabularyRecord | null> {
    const row = await this.prisma.vocabulary.findFirst({
      where: {
        id: vocabularyId,
        tenant_id: tenantId
      },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        statut: true,
        vocabulary_type: {
          select: {
            code: true
          }
        }
      }
    });

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      code: row.code,
      libelle_fr: row.libelle_fr,
      libelle_ar: row.libelle_ar,
      statut: row.statut,
      vocabulary_type_code: row.vocabulary_type.code
    };
  }

  async findManyByTenant(
    tenantId: string,
    filter: ListSectorsFilter = {}
  ): Promise<SectorZoneRecord[]> {
    const where: Prisma.SectorZoneWhereInput = {
      tenant_id: tenantId,
      ...(filter.type_entite_id ? { type_entite_id: filter.type_entite_id } : {}),
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(filter.ancestor_path ? { path: { startsWith: filter.ancestor_path } } : {}),
      ...(filter.search
        ? {
            OR: [
              { code: { contains: filter.search, mode: "insensitive" } },
              { libelle_fr: { contains: filter.search, mode: "insensitive" } },
              { libelle_ar: { contains: filter.search, mode: "insensitive" } }
            ]
          }
        : {})
    };

    const rows = await this.prisma.sectorZone.findMany({
      where,
      select: SECTOR_SELECT,
      orderBy: [{ code: "asc" }]
    });

    return rows.map(mapRecord);
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<SectorZoneRecord | null> {
    const row = await this.prisma.sectorZone.findFirst({
      where: {
        id,
        tenant_id: tenantId
      },
      select: SECTOR_SELECT
    });
    return row ? mapRecord(row) : null;
  }

  async findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<SectorZoneRecord | null> {
    const row = await this.prisma.sectorZone.findFirst({
      where: {
        tenant_id: tenantId,
        code: { equals: normalizedCode, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {})
      },
      select: SECTOR_SELECT
    });
    return row ? mapRecord(row) : null;
  }

  async isReferenced(tenantId: string, id: string): Promise<boolean> {
    const childCount = await this.prisma.sectorZone.count({
      where: {
        tenant_id: tenantId,
        parent_id: id
      }
    });
    return childCount > 0;
  }

  async create(tenantId: string, input: CreateSectorInput): Promise<SectorZoneRecord> {
    const row = await this.prisma.sectorZone.create({
      data: {
        id: input.id,
        tenant_id: tenantId,
        code: input.code,
        libelle_fr: input.libelle_fr,
        libelle_ar: input.libelle_ar,
        type_entite_id: input.type_entite_id,
        parent_id: input.parent_id,
        path: input.path,
        responsable_user_id: input.responsable_user_id,
        statut: "ACTIF",
        description: input.description,
        created_by: input.created_by,
        updated_by: input.created_by
      },
      select: SECTOR_SELECT
    });
    return mapRecord(row);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateSectorInput
  ): Promise<SectorZoneRecord | null> {
    const where: Prisma.SectorZoneWhereInput = {
      id,
      tenant_id: tenantId,
      ...(input.expected_version_lock !== undefined
        ? { version_lock: input.expected_version_lock }
        : {})
    };

    const data: Prisma.SectorZoneUncheckedUpdateManyInput = {
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
      ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
      ...(input.type_entite_id !== undefined ? { type_entite_id: input.type_entite_id } : {}),
      ...(input.parent_id !== undefined ? { parent_id: input.parent_id } : {}),
      ...(input.path_update !== undefined ? { path: input.path_update.new_path } : {}),
      ...(input.responsable_user_id !== undefined
        ? { responsable_user_id: input.responsable_user_id }
        : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      updated_by: input.updated_by,
      version_lock: { increment: 1 }
    };

    const updatedRow = await this.prisma.$transaction(async (tx) => {
      const result = await tx.sectorZone.updateMany({ where, data });
      if (result.count === 0) {
        return null;
      }

      if (input.path_update && input.path_update.old_path !== input.path_update.new_path) {
        const { old_path: oldPath, new_path: newPath } = input.path_update;
        const likePattern = `${oldPath}%`;
        const prefixSliceStart = oldPath.length + 1;

        await tx.$executeRaw`
          UPDATE "ref_secteur_zone"
          SET "path" = ${newPath} || SUBSTRING("path" FROM ${prefixSliceStart}),
              "updated_by" = ${input.updated_by}::uuid,
              "updated_at" = NOW()
          WHERE "tenant_id" = ${tenantId}::uuid
            AND "id" <> ${id}::uuid
            AND "path" LIKE ${likePattern}
        `;
      }

      return tx.sectorZone.findFirst({
        where: { id, tenant_id: tenantId },
        select: SECTOR_SELECT
      });
    });

    return updatedRow ? mapRecord(updatedRow) : null;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<SectorZoneRecord | null> {
    const where: Prisma.SectorZoneWhereInput = {
      id,
      tenant_id: tenantId,
      ...(expectedVersionLock !== undefined ? { version_lock: expectedVersionLock } : {})
    };

    const result = await this.prisma.sectorZone.updateMany({
      where,
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      }
    });

    if (result.count === 0) {
      return null;
    }

    return this.findByIdAndTenant(tenantId, id);
  }
}
