import type { PrismaClient } from "../../generated/prisma/index.js";
import type { ActiveStatus } from "./vocabularies.schema.js";

export interface VocabularyTypeRecord {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  is_hierarchical: boolean;
  is_system: boolean;
}

export interface VocabularyTypeSummaryRecord {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface VocabularyRecord {
  id: string;
  tenant_id: string;
  type_vocabulaire_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  ordre_affichage: number;
  statut: ActiveStatus;
  children_count: number;
  version_lock: number;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
}

export interface VocabularyChildRecord extends VocabularyRecord {
  type_vocabulaire: VocabularyTypeSummaryRecord;
  linked_at: Date;
}

export interface VocabularyHierarchyEdge {
  parent_vocabulaire_id: string;
  child_vocabulaire_id: string;
}

export interface ListVocabulariesFilter {
  type_vocabulaire_id?: string;
  statut?: ActiveStatus;
  search?: string;
}

export interface CreateVocabularyInput {
  type_vocabulaire_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  ordre_affichage: number;
  created_by: string;
}

export interface UpdateVocabularyInput {
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  ordre_affichage?: number;
  updated_by: string;
  expected_version_lock?: number;
}

export interface VocabulariesRepository {
  findTypesByTenant(tenantId: string): Promise<VocabularyTypeRecord[]>;
  findTypeByIdAndTenant(tenantId: string, id: string): Promise<VocabularyTypeRecord | null>;
  findManyByTenant(
    tenantId: string,
    filter: ListVocabulariesFilter
  ): Promise<VocabularyRecord[]>;
  findByIdAndTenant(tenantId: string, id: string): Promise<VocabularyRecord | null>;
  findManyByIdsAndTenant(tenantId: string, ids: string[]): Promise<VocabularyRecord[]>;
  findByCodeInType(
    tenantId: string,
    typeId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<VocabularyRecord | null>;
  countActiveChildren(tenantId: string, parentId: string): Promise<number>;
  findChildrenByParent(tenantId: string, parentId: string): Promise<VocabularyChildRecord[]>;
  findAllHierarchyEdgesByTenant(tenantId: string): Promise<VocabularyHierarchyEdge[]>;
  createHierarchyLinks(
    tenantId: string,
    parentId: string,
    childIds: string[],
    createdBy: string
  ): Promise<void>;
  deleteHierarchyLink(tenantId: string, parentId: string, childId: string): Promise<boolean>;
  create(tenantId: string, input: CreateVocabularyInput): Promise<VocabularyRecord>;
  update(
    tenantId: string,
    id: string,
    input: UpdateVocabularyInput
  ): Promise<VocabularyRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<VocabularyRecord | null>;
}

interface PrismaVocabularyWithCount {
  id: string;
  tenant_id: string;
  type_vocabulaire_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  ordre_affichage: number;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  _count: {
    child_links: number;
  };
}

function mapVocabularyRecord(row: PrismaVocabularyWithCount): VocabularyRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    type_vocabulaire_id: row.type_vocabulaire_id,
    code: row.code,
    libelle_fr: row.libelle_fr,
    libelle_ar: row.libelle_ar,
    ordre_affichage: row.ordre_affichage,
    statut: row.statut,
    children_count: row._count.child_links,
    version_lock: row.version_lock,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by
  };
}

export class PrismaVocabulariesRepository implements VocabulariesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findTypesByTenant(tenantId: string): Promise<VocabularyTypeRecord[]> {
    return this.prisma.vocabularyType.findMany({
      where: { tenant_id: tenantId },
      orderBy: [{ libelle_fr: "asc" }],
      select: {
        id: true,
        tenant_id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        is_hierarchical: true,
        is_system: true
      }
    });
  }

  async findTypeByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<VocabularyTypeRecord | null> {
    return this.prisma.vocabularyType.findFirst({
      where: { id, tenant_id: tenantId },
      select: {
        id: true,
        tenant_id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        is_hierarchical: true,
        is_system: true
      }
    });
  }

  async findManyByTenant(
    tenantId: string,
    filter: ListVocabulariesFilter
  ): Promise<VocabularyRecord[]> {
    const search = filter.search?.trim();
    const rows = await this.prisma.vocabulary.findMany({
      where: {
        tenant_id: tenantId,
        ...(filter.type_vocabulaire_id
          ? { type_vocabulaire_id: filter.type_vocabulaire_id }
          : {}),
        ...(filter.statut ? { statut: filter.statut } : {}),
        ...(search && search.length > 0
          ? {
              OR: [
                { code: { contains: search, mode: "insensitive" } },
                { libelle_fr: { contains: search, mode: "insensitive" } },
                { libelle_ar: { contains: search, mode: "insensitive" } }
              ]
            }
          : {})
      },
      include: {
        _count: {
          select: { child_links: true }
        }
      },
      orderBy: [{ ordre_affichage: "asc" }, { code: "asc" }]
    });

    return rows.map(mapVocabularyRecord);
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<VocabularyRecord | null> {
    const row = await this.prisma.vocabulary.findFirst({
      where: { id, tenant_id: tenantId },
      include: {
        _count: {
          select: { child_links: true }
        }
      }
    });

    return row ? mapVocabularyRecord(row) : null;
  }

  async findManyByIdsAndTenant(tenantId: string, ids: string[]): Promise<VocabularyRecord[]> {
    if (ids.length === 0) {
      return [];
    }

    const rows = await this.prisma.vocabulary.findMany({
      where: {
        tenant_id: tenantId,
        id: { in: ids }
      },
      include: {
        _count: {
          select: { child_links: true }
        }
      }
    });

    return rows.map(mapVocabularyRecord);
  }

  async findByCodeInType(
    tenantId: string,
    typeId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<VocabularyRecord | null> {
    const row = await this.prisma.vocabulary.findFirst({
      where: {
        tenant_id: tenantId,
        type_vocabulaire_id: typeId,
        code: normalizedCode,
        ...(excludeId ? { id: { not: excludeId } } : {})
      },
      include: {
        _count: {
          select: { child_links: true }
        }
      }
    });

    return row ? mapVocabularyRecord(row) : null;
  }

  async countActiveChildren(tenantId: string, parentId: string): Promise<number> {
    return this.prisma.vocabularyHierarchy.count({
      where: {
        tenant_id: tenantId,
        parent_vocabulaire_id: parentId,
        child: {
          tenant_id: tenantId,
          statut: "ACTIF"
        }
      }
    });
  }

  async findChildrenByParent(
    tenantId: string,
    parentId: string
  ): Promise<VocabularyChildRecord[]> {
    const links = await this.prisma.vocabularyHierarchy.findMany({
      where: {
        tenant_id: tenantId,
        parent_vocabulaire_id: parentId
      },
      include: {
        child: {
          include: {
            vocabulary_type: {
              select: {
                id: true,
                code: true,
                libelle_fr: true,
                libelle_ar: true
              }
            },
            _count: {
              select: { child_links: true }
            }
          }
        }
      },
      orderBy: [{ child: { ordre_affichage: "asc" } }, { child: { code: "asc" } }]
    });

    return links.map((link) => ({
      ...mapVocabularyRecord(link.child),
      type_vocabulaire: link.child.vocabulary_type,
      linked_at: link.created_at
    }));
  }

  async findAllHierarchyEdgesByTenant(tenantId: string): Promise<VocabularyHierarchyEdge[]> {
    return this.prisma.vocabularyHierarchy.findMany({
      where: { tenant_id: tenantId },
      select: {
        parent_vocabulaire_id: true,
        child_vocabulaire_id: true
      }
    });
  }

  async createHierarchyLinks(
    tenantId: string,
    parentId: string,
    childIds: string[],
    createdBy: string
  ): Promise<void> {
    if (childIds.length === 0) {
      return;
    }

    await this.prisma.vocabularyHierarchy.createMany({
      data: childIds.map((childId) => ({
        tenant_id: tenantId,
        parent_vocabulaire_id: parentId,
        child_vocabulaire_id: childId,
        created_by: createdBy
      }))
    });
  }

  async deleteHierarchyLink(
    tenantId: string,
    parentId: string,
    childId: string
  ): Promise<boolean> {
    const result = await this.prisma.vocabularyHierarchy.deleteMany({
      where: {
        tenant_id: tenantId,
        parent_vocabulaire_id: parentId,
        child_vocabulaire_id: childId
      }
    });

    return result.count > 0;
  }

  async create(tenantId: string, input: CreateVocabularyInput): Promise<VocabularyRecord> {
    const created = await this.prisma.vocabulary.create({
      data: {
        tenant_id: tenantId,
        type_vocabulaire_id: input.type_vocabulaire_id,
        code: input.code,
        libelle_fr: input.libelle_fr,
        libelle_ar: input.libelle_ar,
        ordre_affichage: input.ordre_affichage,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by
      },
      include: {
        _count: {
          select: { child_links: true }
        }
      }
    });

    return mapVocabularyRecord(created);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateVocabularyInput
  ): Promise<VocabularyRecord | null> {
    const updated = await this.prisma.vocabulary.updateMany({
      where: {
        id,
        tenant_id: tenantId,
        ...(input.expected_version_lock !== undefined
          ? { version_lock: input.expected_version_lock }
          : {})
      },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
        ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
        ...(input.ordre_affichage !== undefined
          ? { ordre_affichage: input.ordre_affichage }
          : {}),
        updated_by: input.updated_by,
        version_lock: { increment: 1 }
      }
    });

    if (updated.count === 0) {
      return null;
    }

    return this.findByIdAndTenant(tenantId, id);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<VocabularyRecord | null> {
    const updated = await this.prisma.vocabulary.updateMany({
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

    if (updated.count === 0) {
      return null;
    }

    return this.findByIdAndTenant(tenantId, id);
  }
}
