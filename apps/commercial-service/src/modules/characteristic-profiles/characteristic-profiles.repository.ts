import { Prisma, type PrismaClient } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { ActiveStatus } from "./characteristic-profiles.schema.js";

export interface ProfileVocabularySummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface ProfileVocabularyTypeSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface ProfileVocabularyLookupRecord {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
  vocabulary_type_code: string;
}

export interface CharacteristicProfileLineRecord {
  id: string;
  tenant_id: string;
  profil_id: string;
  type_caracteristique_id: string;
  type_caracteristique: ProfileVocabularySummary;
  saisie_libre: boolean;
  type_vocabulaire_id: string | null;
  type_vocabulaire: ProfileVocabularyTypeSummary | null;
  obligatoire: boolean;
  ordre_affichage: number;
  unite_affichage: string | null;
  inclure_designation_pdf: boolean;
}

export interface CharacteristicProfileRecord {
  id: string;
  tenant_id: string;
  type_article_id: string;
  type_article: ProfileVocabularySummary;
  marque_id: string | null;
  marque: ProfileVocabularySummary | null;
  modele_id: string | null;
  modele: ProfileVocabularySummary | null;
  heriter_parent: boolean;
  statut: ActiveStatus;
  lignes: CharacteristicProfileLineRecord[];
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
}

export interface ListCharacteristicProfilesFilter {
  type_article_id?: string;
  marque_id?: string;
  modele_id?: string;
  statut?: ActiveStatus;
  q?: string;
  page: number;
  limit: number;
}

export interface CreateCharacteristicProfileLineData {
  type_caracteristique_id: string;
  saisie_libre: boolean;
  type_vocabulaire_id: string | null;
  obligatoire: boolean;
  ordre_affichage: number;
  unite_affichage: string | null;
  inclure_designation_pdf: boolean;
}

export interface CreateCharacteristicProfileData {
  type_article_id: string;
  marque_id: string | null;
  modele_id: string | null;
  heriter_parent: boolean;
  lignes: CreateCharacteristicProfileLineData[];
  created_by: string;
}

export interface UpdateCharacteristicProfileData {
  type_article_id?: string;
  marque_id?: string | null;
  modele_id?: string | null;
  heriter_parent?: boolean;
  lignes?: CreateCharacteristicProfileLineData[];
  updated_by: string;
}

export interface CharacteristicProfilesRepository {
  findManyByTenant(
    tenantId: string,
    filter: ListCharacteristicProfilesFilter
  ): Promise<{ items: CharacteristicProfileRecord[]; total: number }>;
  findByIdAndTenant(tenantId: string, id: string): Promise<CharacteristicProfileRecord | null>;
  findByAxesAndTenant(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null
  ): Promise<CharacteristicProfileRecord | null>;
  findActiveChainForResolve(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null
  ): Promise<{
    level1: CharacteristicProfileRecord | null;
    level2: CharacteristicProfileRecord | null;
    level3: CharacteristicProfileRecord | null;
  }>;
  create(
    tenantId: string,
    data: CreateCharacteristicProfileData
  ): Promise<CharacteristicProfileRecord>;
  update(
    tenantId: string,
    id: string,
    data: UpdateCharacteristicProfileData
  ): Promise<CharacteristicProfileRecord>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string
  ): Promise<CharacteristicProfileRecord>;
  findVocabularyByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<ProfileVocabularyLookupRecord | null>;
  findVocabularyTypeByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<ProfileVocabularyTypeSummary | null>;
  findActiveVocabulariesByTypeIds(
    tenantId: string,
    typeIds: string[]
  ): Promise<Map<string, ProfileVocabularySummary[]>>;
  countHierarchyChildrenByParentAndTypeCode(
    tenantId: string,
    parentId: string,
    childTypeCode: string
  ): Promise<number>;
  hasHierarchyLink(tenantId: string, parentId: string, childId: string): Promise<boolean>;
}

const VOCAB_SUMMARY_SELECT = {
  id: true,
  code: true,
  libelle_fr: true,
  libelle_ar: true
} as const;

const VOCAB_TYPE_SUMMARY_SELECT = {
  id: true,
  code: true,
  libelle_fr: true,
  libelle_ar: true
} as const;

const PROFILE_INCLUDE = {
  type_article: { select: VOCAB_SUMMARY_SELECT },
  marque: { select: VOCAB_SUMMARY_SELECT },
  modele: { select: VOCAB_SUMMARY_SELECT },
  lignes: {
    orderBy: [{ ordre_affichage: "asc" }, { type_caracteristique: { libelle_fr: "asc" } }],
    include: {
      type_caracteristique: { select: VOCAB_SUMMARY_SELECT },
      type_vocabulaire: { select: VOCAB_TYPE_SUMMARY_SELECT }
    }
  }
} satisfies Prisma.CharacteristicProfileInclude;

type ProfileWithRelations = Prisma.CharacteristicProfileGetPayload<{
  include: typeof PROFILE_INCLUDE;
}>;

function mapProfileRecord(row: ProfileWithRelations): CharacteristicProfileRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    type_article_id: row.type_article_id,
    type_article: row.type_article,
    marque_id: row.marque_id,
    marque: row.marque,
    modele_id: row.modele_id,
    modele: row.modele,
    heriter_parent: row.heriter_parent,
    statut: row.statut,
    lignes: row.lignes.map((line) => ({
      id: line.id,
      tenant_id: line.tenant_id,
      profil_id: line.profil_id,
      type_caracteristique_id: line.type_caracteristique_id,
      type_caracteristique: line.type_caracteristique,
      saisie_libre: line.saisie_libre,
      type_vocabulaire_id: line.type_vocabulaire_id,
      type_vocabulaire: line.type_vocabulaire,
      obligatoire: line.obligatoire,
      ordre_affichage: line.ordre_affichage,
      unite_affichage: line.unite_affichage,
      inclure_designation_pdf: line.inclure_designation_pdf
    })),
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock
  };
}

export class PrismaCharacteristicProfilesRepository implements CharacteristicProfilesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(
    tenantId: string,
    filter: ListCharacteristicProfilesFilter
  ): Promise<{ items: CharacteristicProfileRecord[]; total: number }> {
    const q = filter.q?.trim();
    const where: Prisma.CharacteristicProfileWhereInput = {
      tenant_id: tenantId,
      ...(filter.type_article_id ? { type_article_id: filter.type_article_id } : {}),
      ...(filter.marque_id ? { marque_id: filter.marque_id } : {}),
      ...(filter.modele_id ? { modele_id: filter.modele_id } : {}),
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(q && q.length > 0
        ? {
            OR: [
              { type_article: { code: { contains: q, mode: "insensitive" } } },
              { type_article: { libelle_fr: { contains: q, mode: "insensitive" } } },
              { type_article: { libelle_ar: { contains: q, mode: "insensitive" } } },
              { marque: { code: { contains: q, mode: "insensitive" } } },
              { marque: { libelle_fr: { contains: q, mode: "insensitive" } } },
              { modele: { code: { contains: q, mode: "insensitive" } } },
              { modele: { libelle_fr: { contains: q, mode: "insensitive" } } }
            ]
          }
        : {})
    };

    const skip = (filter.page - 1) * filter.limit;
    const [rows, total] = await Promise.all([
      this.prisma.characteristicProfile.findMany({
        where,
        include: PROFILE_INCLUDE,
        orderBy: [
          { type_article: { libelle_fr: "asc" } },
          { marque_id: { sort: "asc", nulls: "first" } },
          { modele_id: { sort: "asc", nulls: "first" } }
        ],
        skip,
        take: filter.limit
      }),
      this.prisma.characteristicProfile.count({ where })
    ]);

    return {
      items: rows.map(mapProfileRecord),
      total
    };
  }

  async findByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<CharacteristicProfileRecord | null> {
    const row = await this.prisma.characteristicProfile.findFirst({
      where: { tenant_id: tenantId, id },
      include: PROFILE_INCLUDE
    });
    return row ? mapProfileRecord(row) : null;
  }

  async findByAxesAndTenant(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null
  ): Promise<CharacteristicProfileRecord | null> {
    const row = await this.prisma.characteristicProfile.findFirst({
      where: {
        tenant_id: tenantId,
        type_article_id: typeArticleId,
        marque_id: marqueId,
        modele_id: modeleId
      },
      include: PROFILE_INCLUDE
    });
    return row ? mapProfileRecord(row) : null;
  }

  async findActiveChainForResolve(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null
  ): Promise<{
    level1: CharacteristicProfileRecord | null;
    level2: CharacteristicProfileRecord | null;
    level3: CharacteristicProfileRecord | null;
  }> {
    const [level1Row, level2Row, level3Row] = await Promise.all([
      this.prisma.characteristicProfile.findFirst({
        where: {
          tenant_id: tenantId,
          type_article_id: typeArticleId,
          marque_id: null,
          modele_id: null,
          statut: "ACTIF"
        },
        include: PROFILE_INCLUDE
      }),
      marqueId
        ? this.prisma.characteristicProfile.findFirst({
            where: {
              tenant_id: tenantId,
              type_article_id: typeArticleId,
              marque_id: marqueId,
              modele_id: null,
              statut: "ACTIF"
            },
            include: PROFILE_INCLUDE
          })
        : Promise.resolve(null),
      marqueId && modeleId
        ? this.prisma.characteristicProfile.findFirst({
            where: {
              tenant_id: tenantId,
              type_article_id: typeArticleId,
              marque_id: marqueId,
              modele_id: modeleId,
              statut: "ACTIF"
            },
            include: PROFILE_INCLUDE
          })
        : Promise.resolve(null)
    ]);

    return {
      level1: level1Row ? mapProfileRecord(level1Row) : null,
      level2: level2Row ? mapProfileRecord(level2Row) : null,
      level3: level3Row ? mapProfileRecord(level3Row) : null
    };
  }

  async create(
    tenantId: string,
    data: CreateCharacteristicProfileData
  ): Promise<CharacteristicProfileRecord> {
    try {
      const row = await this.prisma.characteristicProfile.create({
        data: {
          tenant_id: tenantId,
          type_article_id: data.type_article_id,
          marque_id: data.marque_id,
          modele_id: data.modele_id,
          heriter_parent: data.heriter_parent,
          statut: "ACTIF",
          created_by: data.created_by,
          updated_by: data.created_by,
          lignes: {
            create: data.lignes.map((line) => ({
              tenant_id: tenantId,
              type_caracteristique_id: line.type_caracteristique_id,
              saisie_libre: line.saisie_libre,
              type_vocabulaire_id: line.type_vocabulaire_id,
              obligatoire: line.obligatoire,
              ordre_affichage: line.ordre_affichage,
              unite_affichage: line.unite_affichage,
              inclure_designation_pdf: line.inclure_designation_pdf
            }))
          }
        },
        include: PROFILE_INCLUDE
      });
      return mapProfileRecord(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError(
          409,
          "ERR-CHAR-PROF-DUPLICATE",
          "A characteristic profile already exists for this combination of axes"
        );
      }
      throw error;
    }
  }

  async update(
    tenantId: string,
    id: string,
    data: UpdateCharacteristicProfileData
  ): Promise<CharacteristicProfileRecord> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        if (data.lignes !== undefined) {
          await tx.characteristicProfileLine.deleteMany({
            where: { tenant_id: tenantId, profil_id: id }
          });
        }

        return tx.characteristicProfile.update({
          where: { id },
          data: {
            ...(data.type_article_id !== undefined
              ? { type_article_id: data.type_article_id }
              : {}),
            ...(data.marque_id !== undefined ? { marque_id: data.marque_id } : {}),
            ...(data.modele_id !== undefined ? { modele_id: data.modele_id } : {}),
            ...(data.heriter_parent !== undefined ? { heriter_parent: data.heriter_parent } : {}),
            updated_by: data.updated_by,
            version_lock: { increment: 1 },
            ...(data.lignes !== undefined
              ? {
                  lignes: {
                    create: data.lignes.map((line) => ({
                      tenant_id: tenantId,
                      type_caracteristique_id: line.type_caracteristique_id,
                      saisie_libre: line.saisie_libre,
                      type_vocabulaire_id: line.type_vocabulaire_id,
                      obligatoire: line.obligatoire,
                      ordre_affichage: line.ordre_affichage,
                      unite_affichage: line.unite_affichage,
                      inclure_designation_pdf: line.inclure_designation_pdf
                    }))
                  }
                }
              : {})
          },
          include: PROFILE_INCLUDE
        });
      });

      return mapProfileRecord(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError(
          409,
          "ERR-CHAR-PROF-DUPLICATE",
          "A characteristic profile already exists for this combination of axes"
        );
      }
      throw error;
    }
  }

  async updateStatus(
    _tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string
  ): Promise<CharacteristicProfileRecord> {
    const row = await this.prisma.characteristicProfile.update({
      where: { id },
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      },
      include: PROFILE_INCLUDE
    });
    return mapProfileRecord(row);
  }

  async findVocabularyByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<ProfileVocabularyLookupRecord | null> {
    const row = await this.prisma.vocabulary.findFirst({
      where: { tenant_id: tenantId, id },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        statut: true,
        vocabulary_type: { select: { code: true } }
      }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      libelle_fr: row.libelle_fr,
      libelle_ar: row.libelle_ar,
      statut: row.statut,
      vocabulary_type_code: row.vocabulary_type.code
    };
  }

  async findVocabularyTypeByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<ProfileVocabularyTypeSummary | null> {
    return this.prisma.vocabularyType.findFirst({
      where: { tenant_id: tenantId, id },
      select: VOCAB_TYPE_SUMMARY_SELECT
    });
  }

  async findActiveVocabulariesByTypeIds(
    tenantId: string,
    typeIds: string[]
  ): Promise<Map<string, ProfileVocabularySummary[]>> {
    const map = new Map<string, ProfileVocabularySummary[]>();
    if (typeIds.length === 0) return map;

    const rows = await this.prisma.vocabulary.findMany({
      where: {
        tenant_id: tenantId,
        type_vocabulaire_id: { in: typeIds },
        statut: "ACTIF"
      },
      orderBy: [{ ordre_affichage: "asc" }, { libelle_fr: "asc" }],
      select: {
        id: true,
        type_vocabulaire_id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true
      }
    });

    for (const row of rows) {
      const list = map.get(row.type_vocabulaire_id);
      const summary: ProfileVocabularySummary = {
        id: row.id,
        code: row.code,
        libelle_fr: row.libelle_fr,
        libelle_ar: row.libelle_ar
      };
      if (list) {
        list.push(summary);
      } else {
        map.set(row.type_vocabulaire_id, [summary]);
      }
    }
    return map;
  }

  async countHierarchyChildrenByParentAndTypeCode(
    tenantId: string,
    parentId: string,
    childTypeCode: string
  ): Promise<number> {
    return this.prisma.vocabularyHierarchy.count({
      where: {
        tenant_id: tenantId,
        parent_vocabulaire_id: parentId,
        child: {
          vocabulary_type: {
            code: childTypeCode
          }
        }
      }
    });
  }

  async hasHierarchyLink(
    tenantId: string,
    parentId: string,
    childId: string
  ): Promise<boolean> {
    const link = await this.prisma.vocabularyHierarchy.findFirst({
      where: {
        tenant_id: tenantId,
        parent_vocabulaire_id: parentId,
        child_vocabulaire_id: childId
      },
      select: { id: true }
    });
    return link !== null;
  }
}
