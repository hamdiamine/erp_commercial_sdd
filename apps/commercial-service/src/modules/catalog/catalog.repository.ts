import type {
  ActiveStatus,
  ArticleStatus,
  NegativeStockPolicy,
  Prisma,
  PrismaClient,
  StockManagementMode
} from "../../generated/prisma/index.js";

export interface CatalogVocabularySummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface CatalogVocabularyLookup extends CatalogVocabularySummary {
  statut: ActiveStatus;
  type_vocabulaire_id?: string;
  vocabulary_type_code: string;
}

export interface CatalogVatSummary {
  id: string;
  code: string;
  taux: string;
  libelle: string;
  libelle_ar: string | null;
}

export interface CatalogVatLookup extends CatalogVatSummary {
  statut: ActiveStatus;
}

export interface ArticleFamilyRecord {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  nature_id: string;
  nature: CatalogVocabularySummary;
  tva_defaut_id: string;
  tva_defaut: CatalogVatSummary;
  compte_produit: string;
  axe_analytique_code: string | null;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface ArticleSubFamilyRecord {
  id: string;
  tenant_id: string;
  code: string;
  famille_id: string;
  parent_sous_famille_id: string | null;
  path: string;
  libelle_fr: string;
  libelle_ar: string | null;
  remise_max_pct: string | null;
  description: string | null;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface ArticleCharacteristicRecord {
  id: string;
  tenant_id: string;
  article_id: string;
  type_caracteristique_id: string;
  type_caracteristique: CatalogVocabularySummary;
  valeur_texte: string | null;
  valeur_vocabulaire_id: string | null;
  valeur_vocabulaire: CatalogVocabularySummary | null;
}

export interface ArticleCharacteristicWriteInput {
  type_caracteristique_id: string;
  valeur_texte: string | null;
  valeur_vocabulaire_id: string | null;
}

export interface ArticleServiceRecord {
  id: string;
  tenant_id: string;
  code: string;
  type_article_id: string;
  type_article: CatalogVocabularySummary;
  marque_id?: string | null;
  marque?: CatalogVocabularySummary | null;
  modele_id?: string | null;
  modele?: CatalogVocabularySummary | null;
  designation_fr: string;
  designation_ar: string | null;
  famille_id: string;
  sous_famille_id: string;
  unite_id: string;
  unite: CatalogVocabularySummary;
  type_entite_indexation_id: string | null;
  type_entite_indexation: CatalogVocabularySummary | null;
  soumis_fodec: boolean;
  prix_verrouille_facture: boolean;
  elements_lies_ids: string[];
  mode_gestion_stock?: StockManagementMode;
  politique_stock_negatif?: NegativeStockPolicy;
  seuil_alerte_stock?: string | null;
  stock_securite?: string | null;
  caracteristiques?: ArticleCharacteristicRecord[];
  statut: ArticleStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface SubFamilyPathUpdate {
  old_path: string;
  new_path: string;
}

export interface CreateFamilyRepoInput {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  nature_id: string;
  tva_defaut_id: string;
  compte_produit: string;
  axe_analytique_code: string | null;
  created_by: string;
}

export interface UpdateFamilyRepoInput {
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  nature_id?: string;
  tva_defaut_id?: string;
  compte_produit?: string;
  axe_analytique_code?: string | null;
  updated_by: string;
  expected_version_lock?: number;
}

export interface CreateSubFamilyRepoInput {
  id: string;
  code: string;
  famille_id: string;
  parent_sous_famille_id: string | null;
  path: string;
  libelle_fr: string;
  libelle_ar: string | null;
  remise_max_pct: string | null;
  description: string | null;
  created_by: string;
}

export interface UpdateSubFamilyRepoInput {
  code?: string;
  famille_id?: string;
  parent_sous_famille_id?: string | null;
  path_update?: SubFamilyPathUpdate;
  libelle_fr?: string;
  libelle_ar?: string | null;
  remise_max_pct?: string | null;
  description?: string | null;
  updated_by: string;
  expected_version_lock?: number;
}

export interface CreateItemRepoInput {
  code: string;
  type_article_id: string;
  marque_id?: string | null;
  modele_id?: string | null;
  designation_fr: string;
  designation_ar: string | null;
  famille_id: string;
  sous_famille_id: string;
  unite_id: string;
  type_entite_indexation_id: string | null;
  soumis_fodec: boolean;
  prix_verrouille_facture: boolean;
  elements_lies_ids: string[];
  mode_gestion_stock?: StockManagementMode;
  politique_stock_negatif?: NegativeStockPolicy;
  seuil_alerte_stock?: string | null;
  stock_securite?: string | null;
  caracteristiques?: ArticleCharacteristicWriteInput[];
  created_by: string;
}

export interface UpdateItemRepoInput {
  code?: string;
  type_article_id?: string;
  marque_id?: string | null;
  modele_id?: string | null;
  designation_fr?: string;
  designation_ar?: string | null;
  famille_id?: string;
  sous_famille_id?: string;
  unite_id?: string;
  type_entite_indexation_id?: string | null;
  soumis_fodec?: boolean;
  prix_verrouille_facture?: boolean;
  elements_lies_ids?: string[];
  mode_gestion_stock?: StockManagementMode;
  politique_stock_negatif?: NegativeStockPolicy;
  seuil_alerte_stock?: string | null;
  stock_securite?: string | null;
  caracteristiques?: ArticleCharacteristicWriteInput[];
  updated_by: string;
  expected_version_lock?: number;
}

export interface CatalogRepository {
  // Reference lookups
  findVocabularyById(tenantId: string, vocabularyId: string): Promise<CatalogVocabularyLookup | null>;
  findVatRateById(tenantId: string, vatRateId: string): Promise<CatalogVatLookup | null>;
  countHierarchyChildrenByParentAndTypeCode?(
    tenantId: string,
    parentId: string,
    childTypeCode: string
  ): Promise<number>;
  hasHierarchyLink?(tenantId: string, parentId: string, childId: string): Promise<boolean>;

  // Families
  findAllFamiliesByTenant(tenantId: string): Promise<ArticleFamilyRecord[]>;
  findFamilyById(tenantId: string, id: string): Promise<ArticleFamilyRecord | null>;
  findFamilyByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ArticleFamilyRecord | null>;
  countActiveChildrenOfFamily(tenantId: string, familyId: string): Promise<{
    activeSubFamilies: number;
    activeItems: number;
  }>;
  createFamily(tenantId: string, input: CreateFamilyRepoInput): Promise<ArticleFamilyRecord>;
  updateFamily(
    tenantId: string,
    id: string,
    input: UpdateFamilyRepoInput
  ): Promise<ArticleFamilyRecord | null>;
  updateFamilyStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ArticleFamilyRecord | null>;

  // Sub-Families
  findAllSubFamiliesByTenant(
    tenantId: string,
    familleId?: string
  ): Promise<ArticleSubFamilyRecord[]>;
  findSubFamilyById(tenantId: string, id: string): Promise<ArticleSubFamilyRecord | null>;
  findSubFamilyByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ArticleSubFamilyRecord | null>;
  countChildrenOfSubFamily(
    tenantId: string,
    subFamilyId: string,
    onlyActive: boolean
  ): Promise<{ subFamilies: number; items: number }>;
  createSubFamily(
    tenantId: string,
    input: CreateSubFamilyRepoInput
  ): Promise<ArticleSubFamilyRecord>;
  updateSubFamily(
    tenantId: string,
    id: string,
    input: UpdateSubFamilyRepoInput
  ): Promise<ArticleSubFamilyRecord | null>;
  updateSubFamilyStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ArticleSubFamilyRecord | null>;

  // Items (Articles / Services)
  findAllItemsByTenant(
    tenantId: string,
    filter?: {
      famille_id?: string;
      sous_famille_id?: string;
      marque_id?: string;
      modele_id?: string;
      statut?: ArticleStatus;
    }
  ): Promise<ArticleServiceRecord[]>;
  findItemById(tenantId: string, id: string): Promise<ArticleServiceRecord | null>;
  findItemByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ArticleServiceRecord | null>;
  findItemsByIds(tenantId: string, ids: string[]): Promise<ArticleServiceRecord[]>;
  createItem(tenantId: string, input: CreateItemRepoInput): Promise<ArticleServiceRecord>;
  updateItem(
    tenantId: string,
    id: string,
    input: UpdateItemRepoInput
  ): Promise<ArticleServiceRecord | null>;
  updateItemStatus(
    tenantId: string,
    id: string,
    statut: ArticleStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ArticleServiceRecord | null>;
}

const VOCAB_SUMMARY_SELECT = {
  id: true,
  code: true,
  libelle_fr: true,
  libelle_ar: true
} as const;

const FAMILY_SELECT = {
  id: true,
  tenant_id: true,
  code: true,
  libelle_fr: true,
  libelle_ar: true,
  nature_id: true,
  nature: { select: VOCAB_SUMMARY_SELECT },
  tva_defaut_id: true,
  tva_defaut: {
    select: {
      id: true,
      code: true,
      taux: true,
      libelle: true,
      libelle_ar: true
    }
  },
  compte_produit: true,
  axe_analytique_code: true,
  statut: true,
  version_lock: true,
  created_at: true,
  updated_at: true
} as const;

type RawFamilyRow = Prisma.ArticleFamilyGetPayload<{ select: typeof FAMILY_SELECT }>;

function mapFamily(row: RawFamilyRow): ArticleFamilyRecord {
  return {
    ...row,
    tva_defaut: {
      ...row.tva_defaut,
      taux: row.tva_defaut.taux.toFixed(2)
    }
  };
}

function mapSubFamily(row: {
  id: string;
  tenant_id: string;
  code: string;
  famille_id: string;
  parent_sous_famille_id: string | null;
  path: string;
  libelle_fr: string;
  libelle_ar: string | null;
  remise_max_pct: Prisma.Decimal | null;
  description: string | null;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}): ArticleSubFamilyRecord {
  return {
    ...row,
    remise_max_pct: row.remise_max_pct ? row.remise_max_pct.toFixed(2) : null
  };
}

const ITEM_SELECT = {
  id: true,
  tenant_id: true,
  code: true,
  type_article_id: true,
  type_article: { select: VOCAB_SUMMARY_SELECT },
  marque_id: true,
  marque: { select: VOCAB_SUMMARY_SELECT },
  modele_id: true,
  modele: { select: VOCAB_SUMMARY_SELECT },
  designation_fr: true,
  designation_ar: true,
  famille_id: true,
  sous_famille_id: true,
  unite_id: true,
  unite: { select: VOCAB_SUMMARY_SELECT },
  type_entite_indexation_id: true,
  type_entite_indexation: { select: VOCAB_SUMMARY_SELECT },
  soumis_fodec: true,
  prix_verrouille_facture: true,
  elements_lies_ids: true,
  mode_gestion_stock: true,
  politique_stock_negatif: true,
  seuil_alerte_stock: true,
  stock_securite: true,
  caracteristiques: {
    select: {
      id: true,
      tenant_id: true,
      article_id: true,
      type_caracteristique_id: true,
      type_caracteristique: { select: VOCAB_SUMMARY_SELECT },
      valeur_texte: true,
      valeur_vocabulaire_id: true,
      valeur_vocabulaire: { select: VOCAB_SUMMARY_SELECT }
    }
  },
  statut: true,
  version_lock: true,
  created_at: true,
  updated_at: true
} as const;

type RawItemRow = Prisma.ArticleServiceGetPayload<{ select: typeof ITEM_SELECT }>;

function parseUuidArray(raw: Prisma.JsonValue): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string");
}

function mapItem(row: RawItemRow): ArticleServiceRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code: row.code,
    type_article_id: row.type_article_id,
    type_article: row.type_article,
    marque_id: row.marque_id,
    marque: row.marque,
    modele_id: row.modele_id,
    modele: row.modele,
    designation_fr: row.designation_fr,
    designation_ar: row.designation_ar,
    famille_id: row.famille_id,
    sous_famille_id: row.sous_famille_id,
    unite_id: row.unite_id,
    unite: row.unite,
    type_entite_indexation_id: row.type_entite_indexation_id,
    type_entite_indexation: row.type_entite_indexation,
    soumis_fodec: row.soumis_fodec,
    prix_verrouille_facture: row.prix_verrouille_facture,
    elements_lies_ids: parseUuidArray(row.elements_lies_ids),
    mode_gestion_stock: row.mode_gestion_stock,
    politique_stock_negatif: row.politique_stock_negatif,
    seuil_alerte_stock: row.seuil_alerte_stock ? row.seuil_alerte_stock.toFixed(3) : null,
    stock_securite: row.stock_securite ? row.stock_securite.toFixed(3) : null,
    caracteristiques: row.caracteristiques,
    statut: row.statut,
    version_lock: row.version_lock,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export class PrismaCatalogRepository implements CatalogRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findVocabularyById(
    tenantId: string,
    vocabularyId: string
  ): Promise<CatalogVocabularyLookup | null> {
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
        type_vocabulaire_id: true,
        vocabulary_type: {
          select: { code: true }
        }
      }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      libelle_fr: row.libelle_fr,
      libelle_ar: row.libelle_ar,
      statut: row.statut,
      type_vocabulaire_id: row.type_vocabulaire_id,
      vocabulary_type_code: row.vocabulary_type.code
    };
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

  async findVatRateById(tenantId: string, vatRateId: string): Promise<CatalogVatLookup | null> {
    const row = await this.prisma.vatRate.findFirst({
      where: {
        id: vatRateId,
        tenant_id: tenantId
      },
      select: {
        id: true,
        code: true,
        taux: true,
        libelle: true,
        libelle_ar: true,
        statut: true
      }
    });
    if (!row) return null;
    return {
      ...row,
      taux: row.taux.toFixed(2)
    };
  }

  // Families
  async findAllFamiliesByTenant(tenantId: string): Promise<ArticleFamilyRecord[]> {
    const rows = await this.prisma.articleFamily.findMany({
      where: { tenant_id: tenantId },
      select: FAMILY_SELECT,
      orderBy: [{ code: "asc" }]
    });
    return rows.map(mapFamily);
  }

  async findFamilyById(tenantId: string, id: string): Promise<ArticleFamilyRecord | null> {
    const row = await this.prisma.articleFamily.findFirst({
      where: { id, tenant_id: tenantId },
      select: FAMILY_SELECT
    });
    return row ? mapFamily(row) : null;
  }

  async findFamilyByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ArticleFamilyRecord | null> {
    const row = await this.prisma.articleFamily.findFirst({
      where: {
        tenant_id: tenantId,
        code: normalizedCode,
        ...(excludeId ? { id: { not: excludeId } } : {})
      },
      select: FAMILY_SELECT
    });
    return row ? mapFamily(row) : null;
  }

  async countActiveChildrenOfFamily(
    tenantId: string,
    familyId: string
  ): Promise<{ activeSubFamilies: number; activeItems: number }> {
    const [activeSubFamilies, activeItems] = await Promise.all([
      this.prisma.articleSubFamily.count({
        where: { tenant_id: tenantId, famille_id: familyId, statut: "ACTIF" }
      }),
      this.prisma.articleService.count({
        where: { tenant_id: tenantId, famille_id: familyId, statut: "ACTIF" }
      })
    ]);
    return { activeSubFamilies, activeItems };
  }

  async createFamily(
    tenantId: string,
    input: CreateFamilyRepoInput
  ): Promise<ArticleFamilyRecord> {
    const created = await this.prisma.articleFamily.create({
      data: {
        tenant_id: tenantId,
        code: input.code,
        libelle_fr: input.libelle_fr,
        libelle_ar: input.libelle_ar,
        nature_id: input.nature_id,
        tva_defaut_id: input.tva_defaut_id,
        compte_produit: input.compte_produit,
        axe_analytique_code: input.axe_analytique_code,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by
      },
      select: FAMILY_SELECT
    });
    return mapFamily(created);
  }

  async updateFamily(
    tenantId: string,
    id: string,
    input: UpdateFamilyRepoInput
  ): Promise<ArticleFamilyRecord | null> {
    const res = await this.prisma.articleFamily.updateMany({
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
        ...(input.nature_id !== undefined ? { nature_id: input.nature_id } : {}),
        ...(input.tva_defaut_id !== undefined ? { tva_defaut_id: input.tva_defaut_id } : {}),
        ...(input.compte_produit !== undefined ? { compte_produit: input.compte_produit } : {}),
        ...(input.axe_analytique_code !== undefined
          ? { axe_analytique_code: input.axe_analytique_code }
          : {}),
        updated_by: input.updated_by,
        version_lock: { increment: 1 }
      }
    });
    if (res.count === 0) return null;
    return this.findFamilyById(tenantId, id);
  }

  async updateFamilyStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ArticleFamilyRecord | null> {
    const res = await this.prisma.articleFamily.updateMany({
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
    return this.findFamilyById(tenantId, id);
  }

  // Sub-Families
  async findAllSubFamiliesByTenant(
    tenantId: string,
    familleId?: string
  ): Promise<ArticleSubFamilyRecord[]> {
    const rows = await this.prisma.articleSubFamily.findMany({
      where: {
        tenant_id: tenantId,
        ...(familleId ? { famille_id: familleId } : {})
      },
      orderBy: [{ code: "asc" }]
    });
    return rows.map(mapSubFamily);
  }

  async findSubFamilyById(tenantId: string, id: string): Promise<ArticleSubFamilyRecord | null> {
    const row = await this.prisma.articleSubFamily.findFirst({
      where: { id, tenant_id: tenantId }
    });
    return row ? mapSubFamily(row) : null;
  }

  async findSubFamilyByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ArticleSubFamilyRecord | null> {
    const row = await this.prisma.articleSubFamily.findFirst({
      where: {
        tenant_id: tenantId,
        code: normalizedCode,
        ...(excludeId ? { id: { not: excludeId } } : {})
      }
    });
    return row ? mapSubFamily(row) : null;
  }

  async countChildrenOfSubFamily(
    tenantId: string,
    subFamilyId: string,
    onlyActive: boolean
  ): Promise<{ subFamilies: number; items: number }> {
    const [subFamilies, items] = await Promise.all([
      this.prisma.articleSubFamily.count({
        where: {
          tenant_id: tenantId,
          parent_sous_famille_id: subFamilyId,
          ...(onlyActive ? { statut: "ACTIF" } : {})
        }
      }),
      this.prisma.articleService.count({
        where: {
          tenant_id: tenantId,
          sous_famille_id: subFamilyId,
          ...(onlyActive ? { statut: "ACTIF" } : {})
        }
      })
    ]);
    return { subFamilies, items };
  }

  async createSubFamily(
    tenantId: string,
    input: CreateSubFamilyRepoInput
  ): Promise<ArticleSubFamilyRecord> {
    const created = await this.prisma.articleSubFamily.create({
      data: {
        id: input.id,
        tenant_id: tenantId,
        code: input.code,
        famille_id: input.famille_id,
        parent_sous_famille_id: input.parent_sous_famille_id,
        path: input.path,
        libelle_fr: input.libelle_fr,
        libelle_ar: input.libelle_ar,
        remise_max_pct: input.remise_max_pct,
        description: input.description,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by
      }
    });
    return mapSubFamily(created);
  }

  async updateSubFamily(
    tenantId: string,
    id: string,
    input: UpdateSubFamilyRepoInput
  ): Promise<ArticleSubFamilyRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const res = await tx.articleSubFamily.updateMany({
        where: {
          id,
          tenant_id: tenantId,
          ...(input.expected_version_lock !== undefined
            ? { version_lock: input.expected_version_lock }
            : {})
        },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.famille_id !== undefined ? { famille_id: input.famille_id } : {}),
          ...(input.parent_sous_famille_id !== undefined
            ? { parent_sous_famille_id: input.parent_sous_famille_id }
            : {}),
          ...(input.path_update !== undefined ? { path: input.path_update.new_path } : {}),
          ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
          ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
          ...(input.remise_max_pct !== undefined ? { remise_max_pct: input.remise_max_pct } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          updated_by: input.updated_by,
          version_lock: { increment: 1 }
        }
      });

      if (res.count === 0) return null;

      if (input.path_update && input.path_update.old_path !== input.path_update.new_path) {
        const descendants = await tx.articleSubFamily.findMany({
          where: {
            tenant_id: tenantId,
            id: { not: id },
            path: { startsWith: input.path_update.old_path }
          },
          select: { id: true, path: true }
        });

        for (const desc of descendants) {
          const suffix = desc.path.slice(input.path_update.old_path.length);
          const nextDescPath = `${input.path_update.new_path}${suffix}`;
          await tx.articleSubFamily.updateMany({
            where: { id: desc.id, tenant_id: tenantId },
            data: { path: nextDescPath, updated_by: input.updated_by }
          });
        }
      }

      const updated = await tx.articleSubFamily.findFirst({
        where: { id, tenant_id: tenantId }
      });
      return updated ? mapSubFamily(updated) : null;
    });
  }

  async updateSubFamilyStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ArticleSubFamilyRecord | null> {
    const res = await this.prisma.articleSubFamily.updateMany({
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
    return this.findSubFamilyById(tenantId, id);
  }

  // Items
  async findAllItemsByTenant(
    tenantId: string,
    filter: {
      famille_id?: string;
      sous_famille_id?: string;
      marque_id?: string;
      modele_id?: string;
      statut?: ArticleStatus;
    } = {}
  ): Promise<ArticleServiceRecord[]> {
    const rows = await this.prisma.articleService.findMany({
      where: {
        tenant_id: tenantId,
        ...(filter.famille_id ? { famille_id: filter.famille_id } : {}),
        ...(filter.sous_famille_id ? { sous_famille_id: filter.sous_famille_id } : {}),
        ...(filter.marque_id ? { marque_id: filter.marque_id } : {}),
        ...(filter.modele_id ? { modele_id: filter.modele_id } : {}),
        ...(filter.statut ? { statut: filter.statut } : {})
      },
      select: ITEM_SELECT,
      orderBy: [{ code: "asc" }]
    });
    return rows.map(mapItem);
  }

  async findItemById(tenantId: string, id: string): Promise<ArticleServiceRecord | null> {
    const row = await this.prisma.articleService.findFirst({
      where: { id, tenant_id: tenantId },
      select: ITEM_SELECT
    });
    return row ? mapItem(row) : null;
  }

  async findItemByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ArticleServiceRecord | null> {
    const row = await this.prisma.articleService.findFirst({
      where: {
        tenant_id: tenantId,
        code: normalizedCode,
        ...(excludeId ? { id: { not: excludeId } } : {})
      },
      select: ITEM_SELECT
    });
    return row ? mapItem(row) : null;
  }

  async findItemsByIds(tenantId: string, ids: string[]): Promise<ArticleServiceRecord[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.articleService.findMany({
      where: { tenant_id: tenantId, id: { in: ids } },
      select: ITEM_SELECT
    });
    return rows.map(mapItem);
  }

  async createItem(tenantId: string, input: CreateItemRepoInput): Promise<ArticleServiceRecord> {
    const created = await this.prisma.articleService.create({
      data: {
        tenant_id: tenantId,
        code: input.code,
        type_article_id: input.type_article_id,
        marque_id: input.marque_id ?? null,
        modele_id: input.modele_id ?? null,
        designation_fr: input.designation_fr,
        designation_ar: input.designation_ar,
        famille_id: input.famille_id,
        sous_famille_id: input.sous_famille_id,
        unite_id: input.unite_id,
        type_entite_indexation_id: input.type_entite_indexation_id,
        soumis_fodec: input.soumis_fodec,
        prix_verrouille_facture: input.prix_verrouille_facture,
        elements_lies_ids: input.elements_lies_ids,
        mode_gestion_stock: input.mode_gestion_stock ?? "NON_STOCKE",
        politique_stock_negatif: input.politique_stock_negatif ?? "HERITE_TENANT",
        seuil_alerte_stock: input.seuil_alerte_stock ?? null,
        stock_securite: input.stock_securite ?? null,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by,
        ...(input.caracteristiques && input.caracteristiques.length > 0
          ? {
              caracteristiques: {
                create: input.caracteristiques.map((char) => ({
                  tenant_id: tenantId,
                  type_caracteristique_id: char.type_caracteristique_id,
                  valeur_texte: char.valeur_texte,
                  valeur_vocabulaire_id: char.valeur_vocabulaire_id
                }))
              }
            }
          : {})
      },
      select: ITEM_SELECT
    });
    return mapItem(created);
  }

  async updateItem(
    tenantId: string,
    id: string,
    input: UpdateItemRepoInput
  ): Promise<ArticleServiceRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const res = await tx.articleService.updateMany({
        where: {
          id,
          tenant_id: tenantId,
          ...(input.expected_version_lock !== undefined
            ? { version_lock: input.expected_version_lock }
            : {})
        },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.type_article_id !== undefined
            ? { type_article_id: input.type_article_id }
            : {}),
          ...(input.marque_id !== undefined ? { marque_id: input.marque_id } : {}),
          ...(input.modele_id !== undefined ? { modele_id: input.modele_id } : {}),
          ...(input.designation_fr !== undefined ? { designation_fr: input.designation_fr } : {}),
          ...(input.designation_ar !== undefined ? { designation_ar: input.designation_ar } : {}),
          ...(input.famille_id !== undefined ? { famille_id: input.famille_id } : {}),
          ...(input.sous_famille_id !== undefined
            ? { sous_famille_id: input.sous_famille_id }
            : {}),
          ...(input.unite_id !== undefined ? { unite_id: input.unite_id } : {}),
          ...(input.type_entite_indexation_id !== undefined
            ? { type_entite_indexation_id: input.type_entite_indexation_id }
            : {}),
          ...(input.soumis_fodec !== undefined ? { soumis_fodec: input.soumis_fodec } : {}),
          ...(input.prix_verrouille_facture !== undefined
            ? { prix_verrouille_facture: input.prix_verrouille_facture }
            : {}),
          ...(input.elements_lies_ids !== undefined
            ? { elements_lies_ids: input.elements_lies_ids }
            : {}),
          ...(input.mode_gestion_stock !== undefined
            ? { mode_gestion_stock: input.mode_gestion_stock }
            : {}),
          ...(input.politique_stock_negatif !== undefined
            ? { politique_stock_negatif: input.politique_stock_negatif }
            : {}),
          ...(input.seuil_alerte_stock !== undefined
            ? { seuil_alerte_stock: input.seuil_alerte_stock }
            : {}),
          ...(input.stock_securite !== undefined
            ? { stock_securite: input.stock_securite }
            : {}),
          updated_by: input.updated_by,
          version_lock: { increment: 1 }
        }
      });
      if (res.count === 0) return null;

      if (input.caracteristiques !== undefined) {
        await tx.articleCharacteristic.deleteMany({
          where: { tenant_id: tenantId, article_id: id }
        });
        if (input.caracteristiques.length > 0) {
          await tx.articleCharacteristic.createMany({
            data: input.caracteristiques.map((char) => ({
              tenant_id: tenantId,
              article_id: id,
              type_caracteristique_id: char.type_caracteristique_id,
              valeur_texte: char.valeur_texte,
              valeur_vocabulaire_id: char.valeur_vocabulaire_id
            }))
          });
        }
      }

      const row = await tx.articleService.findFirst({
        where: { id, tenant_id: tenantId },
        select: ITEM_SELECT
      });
      return row ? mapItem(row) : null;
    });
  }

  async updateItemStatus(
    tenantId: string,
    id: string,
    statut: ArticleStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ArticleServiceRecord | null> {
    const res = await this.prisma.articleService.updateMany({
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
    return this.findItemById(tenantId, id);
  }
}
