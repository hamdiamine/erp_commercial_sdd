import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  ArticleCharacteristicRecord,
  ArticleCharacteristicWriteInput,
  ArticleFamilyRecord,
  ArticleServiceRecord,
  ArticleSubFamilyRecord,
  CatalogRepository,
  CatalogVatSummary,
  CatalogVocabularySummary
} from "./catalog.repository.js";
import type {
  ArticleCharacteristicInput,
  CatalogTreeQuery,
  CreateFamilyBody,
  CreateItemBody,
  CreateSubFamilyBody,
  ListFamiliesQuery,
  ListItemsQuery,
  ListSubFamiliesQuery,
  UpdateActiveStatusBody,
  UpdateFamilyBody,
  UpdateItemBody,
  UpdateItemStatusBody,
  UpdateSubFamilyBody
} from "./catalog.schema.js";
import type { CharacteristicProfilesService } from "../characteristic-profiles/characteristic-profiles.service.js";

export interface CatalogActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface ArticleFamilyDto {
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
  statut: ArticleFamilyRecord["statut"];
  version_lock: number;
}

export interface ArticleSubFamilyDto {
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
  statut: ArticleSubFamilyRecord["statut"];
  version_lock: number;
}

export interface ArticleCharacteristicDto {
  id: string;
  tenant_id: string;
  article_id: string;
  type_caracteristique_id: string;
  type_caracteristique: CatalogVocabularySummary;
  valeur_texte: string | null;
  valeur_vocabulaire_id: string | null;
  valeur_vocabulaire: CatalogVocabularySummary | null;
}

export interface ArticleServiceDto {
  id: string;
  tenant_id: string;
  code: string;
  type_article_id: string;
  type_article: CatalogVocabularySummary;
  marque_id: string | null;
  marque: CatalogVocabularySummary | null;
  modele_id: string | null;
  modele: CatalogVocabularySummary | null;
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
  mode_gestion_stock: "NON_STOCKE" | "QUANTITE" | "SERIE";
  politique_stock_negatif: "HERITE_TENANT" | "BLOQUE" | "ALERTE" | "AUTORISE";
  seuil_alerte_stock: string | null;
  stock_securite: string | null;
  caracteristiques: ArticleCharacteristicDto[];
  statut: ArticleServiceRecord["statut"];
  version_lock: number;
}

export interface CatalogSubFamilyTreeNodeDto extends ArticleSubFamilyDto {
  children: CatalogSubFamilyTreeNodeDto[];
  items: ArticleServiceDto[];
}

export interface CatalogFamilyTreeNodeDto extends ArticleFamilyDto {
  sub_families: CatalogSubFamilyTreeNodeDto[];
}

const MAX_SUBFAMILY_DEPTH = 10;
const VOCAB_TYPE_NATURE_FAMILLE = "NATURE_FAMILLE";
const VOCAB_TYPE_ARTICLE = "TYPE_ARTICLE";
const VOCAB_TYPE_MARQUE = "MARQUE";
const VOCAB_TYPE_MODELE = "MODELE";
const VOCAB_TYPE_UNITE_MESURE = "UNITE_MESURE";
const VOCAB_TYPE_ENTITE = "TYPE_ENTITE";

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function getPathDepth(materializedPath: string): number {
  return materializedPath.split("/").filter(Boolean).length;
}

function toFamilyDto(record: ArticleFamilyRecord): ArticleFamilyDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    nature_id: record.nature_id,
    nature: record.nature,
    tva_defaut_id: record.tva_defaut_id,
    tva_defaut: record.tva_defaut,
    compte_produit: record.compte_produit,
    axe_analytique_code: record.axe_analytique_code,
    statut: record.statut,
    version_lock: record.version_lock
  };
}

function toSubFamilyDto(record: ArticleSubFamilyRecord): ArticleSubFamilyDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    famille_id: record.famille_id,
    parent_sous_famille_id: record.parent_sous_famille_id,
    path: record.path,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    remise_max_pct: record.remise_max_pct,
    description: record.description,
    statut: record.statut,
    version_lock: record.version_lock
  };
}

function toCharacteristicDto(record: ArticleCharacteristicRecord): ArticleCharacteristicDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    article_id: record.article_id,
    type_caracteristique_id: record.type_caracteristique_id,
    type_caracteristique: record.type_caracteristique,
    valeur_texte: record.valeur_texte,
    valeur_vocabulaire_id: record.valeur_vocabulaire_id,
    valeur_vocabulaire: record.valeur_vocabulaire
  };
}

function toItemDto(record: ArticleServiceRecord): ArticleServiceDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    type_article_id: record.type_article_id,
    type_article: record.type_article,
    marque_id: record.marque_id ?? null,
    marque: record.marque ?? null,
    modele_id: record.modele_id ?? null,
    modele: record.modele ?? null,
    designation_fr: record.designation_fr,
    designation_ar: record.designation_ar,
    famille_id: record.famille_id,
    sous_famille_id: record.sous_famille_id,
    unite_id: record.unite_id,
    unite: record.unite,
    type_entite_indexation_id: record.type_entite_indexation_id,
    type_entite_indexation: record.type_entite_indexation,
    soumis_fodec: record.soumis_fodec,
    prix_verrouille_facture: record.prix_verrouille_facture,
    elements_lies_ids: record.elements_lies_ids,
    mode_gestion_stock: record.mode_gestion_stock ?? "NON_STOCKE",
    politique_stock_negatif: record.politique_stock_negatif ?? "HERITE_TENANT",
    seuil_alerte_stock: record.seuil_alerte_stock ?? null,
    stock_securite: record.stock_securite ?? null,
    caracteristiques: (record.caracteristiques ?? []).map(toCharacteristicDto),
    statut: record.statut,
    version_lock: record.version_lock
  };
}

function matchesSearchText(q: string | undefined, fields: (string | null | undefined)[]): boolean {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((f) => (f ?? "").toLowerCase().includes(needle));
}

function buildCatalogTree(
  families: ArticleFamilyRecord[],
  subFamilies: ArticleSubFamilyRecord[],
  items: ArticleServiceRecord[],
  query: CatalogTreeQuery
): CatalogFamilyTreeNodeDto[] {
  const search = query.q ?? query.search;
  const { nature_id, statut } = query;

  const itemsBySubFamily = new Map<string, ArticleServiceDto[]>();
  for (const item of items) {
    const itemMatchesSearch = matchesSearchText(search, [
      item.code,
      item.designation_fr,
      item.designation_ar
    ]);
    const itemMatchesStatus = !statut || item.statut === statut;
    if (!itemMatchesSearch || !itemMatchesStatus) continue;

    const list = itemsBySubFamily.get(item.sous_famille_id) ?? [];
    list.push(toItemDto(item));
    itemsBySubFamily.set(item.sous_famille_id, list);
  }
  for (const list of itemsBySubFamily.values()) {
    list.sort((a, b) => a.code.localeCompare(b.code));
  }

  const subFamiliesByFamily = new Map<string, ArticleSubFamilyRecord[]>();
  for (const sf of subFamilies) {
    const list = subFamiliesByFamily.get(sf.famille_id) ?? [];
    list.push(sf);
    subFamiliesByFamily.set(sf.famille_id, list);
  }

  const result: CatalogFamilyTreeNodeDto[] = [];
  const sortedFamilies = [...families].sort((a, b) => a.code.localeCompare(b.code));

  for (const family of sortedFamilies) {
    if (nature_id && family.nature_id !== nature_id) continue;

    const familySubList = subFamiliesByFamily.get(family.id) ?? [];
    const sfNodeMap = new Map<string, CatalogSubFamilyTreeNodeDto>();

    for (const sf of familySubList) {
      sfNodeMap.set(sf.id, {
        ...toSubFamilyDto(sf),
        children: [],
        items: itemsBySubFamily.get(sf.id) ?? []
      });
    }

    const rootSubFamilies: CatalogSubFamilyTreeNodeDto[] = [];
    for (const node of sfNodeMap.values()) {
      if (node.parent_sous_famille_id && sfNodeMap.has(node.parent_sous_famille_id)) {
        sfNodeMap.get(node.parent_sous_famille_id)?.children.push(node);
      } else {
        rootSubFamilies.push(node);
      }
    }

    const pruneSubFamily = (
      node: CatalogSubFamilyTreeNodeDto
    ): CatalogSubFamilyTreeNodeDto | null => {
      node.children.sort((a, b) => a.code.localeCompare(b.code));
      const keptChildren: CatalogSubFamilyTreeNodeDto[] = [];
      for (const child of node.children) {
        const pruned = pruneSubFamily(child);
        if (pruned) keptChildren.push(pruned);
      }
      node.children = keptChildren;

      const sfMatchesSearch = matchesSearchText(search, [
        node.code,
        node.libelle_fr,
        node.libelle_ar
      ]);
      const sfMatchesStatus = !statut || node.statut === statut;
      const selfMatches = sfMatchesSearch && sfMatchesStatus;

      if (selfMatches || node.children.length > 0 || node.items.length > 0) {
        return node;
      }
      return null;
    };

    rootSubFamilies.sort((a, b) => a.code.localeCompare(b.code));
    const keptRoots: CatalogSubFamilyTreeNodeDto[] = [];
    for (const rootSf of rootSubFamilies) {
      const pruned = pruneSubFamily(rootSf);
      if (pruned) keptRoots.push(pruned);
    }

    const familyMatchesSearch = matchesSearchText(search, [
      family.code,
      family.libelle_fr,
      family.libelle_ar
    ]);
    const familyMatchesStatus = !statut || family.statut === statut;
    const familySelfMatches = familyMatchesSearch && familyMatchesStatus;

    if (familySelfMatches || keptRoots.length > 0) {
      result.push({
        ...toFamilyDto(family),
        sub_families: keptRoots
      });
    }
  }

  return result;
}

export class CatalogService {
  constructor(
    private readonly repository: CatalogRepository,
    private readonly eventPublisher: CommercialEventPublisher,
    private readonly characteristicProfilesService?: CharacteristicProfilesService
  ) {}

  private async validateVocabularyOfType(
    tenantId: string,
    vocabularyId: string,
    expectedTypeCode: string,
    errorCode: string,
    fieldName: string
  ): Promise<void> {
    const vocab = await this.repository.findVocabularyById(tenantId, vocabularyId);
    if (!vocab) {
      throw new AppError(404, "NOT_FOUND", `Vocabulary for '${fieldName}' not found`);
    }
    if (vocab.vocabulary_type_code !== expectedTypeCode || vocab.statut !== "ACTIF") {
      throw new AppError(
        400,
        errorCode,
        `${fieldName} must reference an active vocabulary of type '${expectedTypeCode}'`
      );
    }
  }

  private async validateActiveVatRate(tenantId: string, vatRateId: string): Promise<void> {
    const vat = await this.repository.findVatRateById(tenantId, vatRateId);
    if (!vat) {
      throw new AppError(404, "NOT_FOUND", "VAT rate not found");
    }
    if (vat.statut !== "ACTIF") {
      throw new AppError(
        400,
        "ERR-FAM-INVALID-TVA",
        "tva_defaut_id must reference an active VAT rate"
      );
    }
  }

  // ==========================================================================
  // Unified TreeView
  // ==========================================================================
  async getTree(
    ctx: CatalogActorContext,
    query: CatalogTreeQuery = {}
  ): Promise<CatalogFamilyTreeNodeDto[]> {
    const [families, subFamilies, items] = await Promise.all([
      this.repository.findAllFamiliesByTenant(ctx.tenantId),
      this.repository.findAllSubFamiliesByTenant(ctx.tenantId),
      this.repository.findAllItemsByTenant(ctx.tenantId)
    ]);
    return buildCatalogTree(families, subFamilies, items, query);
  }

  // ==========================================================================
  // Families CRUD
  // ==========================================================================
  async listFamilies(
    ctx: CatalogActorContext,
    query: ListFamiliesQuery = {}
  ): Promise<ArticleFamilyDto[]> {
    const search = query.q ?? query.search;
    const families = await this.repository.findAllFamiliesByTenant(ctx.tenantId);
    return families
      .filter((f) => {
        if (query.nature_id && f.nature_id !== query.nature_id) return false;
        if (query.statut && f.statut !== query.statut) return false;
        return matchesSearchText(search, [f.code, f.libelle_fr, f.libelle_ar]);
      })
      .map(toFamilyDto);
  }

  async getFamilyById(ctx: CatalogActorContext, id: string): Promise<ArticleFamilyDto> {
    const record = await this.repository.findFamilyById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Article family not found");
    }
    return toFamilyDto(record);
  }

  async createFamily(ctx: CatalogActorContext, body: CreateFamilyBody): Promise<ArticleFamilyDto> {
    const normalizedCode = normalizeCode(body.code);
    const duplicate = await this.repository.findFamilyByCode(ctx.tenantId, normalizedCode);
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-FAM-001",
        `Article family code '${normalizedCode}' already exists for this tenant`
      );
    }

    await this.validateVocabularyOfType(
      ctx.tenantId,
      body.nature_id,
      VOCAB_TYPE_NATURE_FAMILLE,
      "ERR-FAM-INVALID-NATURE",
      "nature_id"
    );
    await this.validateActiveVatRate(ctx.tenantId, body.tva_defaut_id);

    const created = await this.repository.createFamily(ctx.tenantId, {
      code: normalizedCode,
      libelle_fr: body.libelle_fr.trim(),
      libelle_ar: body.libelle_ar?.trim() || null,
      nature_id: body.nature_id,
      tva_defaut_id: body.tva_defaut_id,
      compte_produit: body.compte_produit.trim(),
      axe_analytique_code: body.axe_analytique_code?.trim() || null,
      created_by: ctx.userId
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "ARTICLE_FAMILY",
        entity_id: created.id,
        code: created.code,
        summary: {
          nature_id: created.nature_id,
          tva_defaut_id: created.tva_defaut_id,
          compte_produit: created.compte_produit
        }
      }
    });

    return toFamilyDto(created);
  }

  async updateFamily(
    ctx: CatalogActorContext,
    id: string,
    body: UpdateFamilyBody
  ): Promise<ArticleFamilyDto> {
    const existing = await this.repository.findFamilyById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Article family not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article family was modified by another request"
      );
    }

    const changedFields: string[] = [];
    let normalizedCode: string | undefined;

    if (body.code !== undefined) {
      normalizedCode = normalizeCode(body.code);
      if (normalizedCode !== existing.code) {
        const duplicate = await this.repository.findFamilyByCode(
          ctx.tenantId,
          normalizedCode,
          existing.id
        );
        if (duplicate) {
          throw new AppError(
            409,
            "ERR-FAM-001",
            `Article family code '${normalizedCode}' already exists for this tenant`
          );
        }
        changedFields.push("code");
      }
    }

    if (body.nature_id !== undefined && body.nature_id !== existing.nature_id) {
      await this.validateVocabularyOfType(
        ctx.tenantId,
        body.nature_id,
        VOCAB_TYPE_NATURE_FAMILLE,
        "ERR-FAM-INVALID-NATURE",
        "nature_id"
      );
      changedFields.push("nature_id");
    }

    if (body.tva_defaut_id !== undefined && body.tva_defaut_id !== existing.tva_defaut_id) {
      await this.validateActiveVatRate(ctx.tenantId, body.tva_defaut_id);
      changedFields.push("tva_defaut_id");
    }

    if (body.libelle_fr !== undefined && body.libelle_fr.trim() !== existing.libelle_fr) {
      changedFields.push("libelle_fr");
    }
    if (body.libelle_ar !== undefined && (body.libelle_ar?.trim() || null) !== existing.libelle_ar) {
      changedFields.push("libelle_ar");
    }
    if (body.compte_produit !== undefined && body.compte_produit.trim() !== existing.compte_produit) {
      changedFields.push("compte_produit");
    }
    if (
      body.axe_analytique_code !== undefined &&
      (body.axe_analytique_code?.trim() || null) !== existing.axe_analytique_code
    ) {
      changedFields.push("axe_analytique_code");
    }

    const updated = await this.repository.updateFamily(ctx.tenantId, id, {
      ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
      ...(body.libelle_fr !== undefined ? { libelle_fr: body.libelle_fr.trim() } : {}),
      ...(body.libelle_ar !== undefined ? { libelle_ar: body.libelle_ar?.trim() || null } : {}),
      ...(body.nature_id !== undefined ? { nature_id: body.nature_id } : {}),
      ...(body.tva_defaut_id !== undefined ? { tva_defaut_id: body.tva_defaut_id } : {}),
      ...(body.compte_produit !== undefined ? { compte_produit: body.compte_produit.trim() } : {}),
      ...(body.axe_analytique_code !== undefined
        ? { axe_analytique_code: body.axe_analytique_code?.trim() || null }
        : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article family was modified by another request"
      );
    }

    if (changedFields.length > 0) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.updated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "ARTICLE_FAMILY",
          entity_id: updated.id,
          code: updated.code,
          changed_fields: changedFields,
          version_lock: updated.version_lock
        }
      });
    }

    return toFamilyDto(updated);
  }

  async updateFamilyStatus(
    ctx: CatalogActorContext,
    id: string,
    body: UpdateActiveStatusBody
  ): Promise<ArticleFamilyDto> {
    const existing = await this.repository.findFamilyById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Article family not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article family was modified by another request"
      );
    }

    if (body.statut === "INACTIF") {
      const counts = await this.repository.countActiveChildrenOfFamily(ctx.tenantId, id);
      if (counts.activeSubFamilies > 0 || counts.activeItems > 0) {
        throw new AppError(
          409,
          "ERR-FAM-002",
          "Cannot deactivate a family that still has active sub-families or active articles"
        );
      }
    }

    const updated = await this.repository.updateFamilyStatus(
      ctx.tenantId,
      id,
      body.statut,
      ctx.userId,
      body.version_lock
    );
    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article family was modified by another request"
      );
    }

    if (existing.statut !== updated.statut) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.status_changed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "ARTICLE_FAMILY",
          entity_id: updated.id,
          code: updated.code,
          previous_status: existing.statut,
          new_status: updated.statut
        }
      });
    }

    return toFamilyDto(updated);
  }

  // ==========================================================================
  // Sub-Families CRUD (Recursive + Materialized Path + Anti-Cycle)
  // ==========================================================================
  async listSubFamilies(
    ctx: CatalogActorContext,
    query: ListSubFamiliesQuery = {}
  ): Promise<ArticleSubFamilyDto[]> {
    const search = query.q ?? query.search;
    const rows = await this.repository.findAllSubFamiliesByTenant(ctx.tenantId, query.famille_id);
    return rows
      .filter((sf) => {
        if (query.statut && sf.statut !== query.statut) return false;
        return matchesSearchText(search, [sf.code, sf.libelle_fr, sf.libelle_ar]);
      })
      .map(toSubFamilyDto);
  }

  async getSubFamilyById(ctx: CatalogActorContext, id: string): Promise<ArticleSubFamilyDto> {
    const record = await this.repository.findSubFamilyById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Article sub-family not found");
    }
    return toSubFamilyDto(record);
  }

  private async validateSubFamilyParentAndComputePath(
    tenantId: string,
    nodeId: string,
    familleId: string,
    parentSubFamilyId: string | null,
    existingNode?: ArticleSubFamilyRecord
  ): Promise<string> {
    if (parentSubFamilyId === null) {
      return `/${nodeId}/`;
    }

    if (existingNode && parentSubFamilyId === existingNode.id) {
      throw new AppError(
        400,
        "ERR-SFAM-CYCLE",
        "A sub-family cannot be attached as its own parent"
      );
    }

    const parent = await this.repository.findSubFamilyById(tenantId, parentSubFamilyId);
    if (!parent) {
      throw new AppError(404, "NOT_FOUND", "Parent sub-family not found");
    }

    if (parent.famille_id !== familleId) {
      throw new AppError(
        400,
        "ERR-SFAM-FAMILY-MISMATCH",
        "Parent sub-family must belong to the same article family"
      );
    }

    if (existingNode && parent.path.includes(`/${existingNode.id}/`)) {
      throw new AppError(
        400,
        "ERR-SFAM-CYCLE",
        "Circular hierarchy reference detected on parent_sous_famille_id"
      );
    }

    const nextDepth = getPathDepth(parent.path) + 1;
    if (nextDepth > MAX_SUBFAMILY_DEPTH) {
      throw new AppError(
        400,
        "ERR-TREE-MAX-DEPTH",
        `Maximum sub-family hierarchy depth (${String(MAX_SUBFAMILY_DEPTH)}) exceeded`
      );
    }

    return `${parent.path}${nodeId}/`;
  }

  async createSubFamily(
    ctx: CatalogActorContext,
    body: CreateSubFamilyBody
  ): Promise<ArticleSubFamilyDto> {
    const normalizedCode = normalizeCode(body.code);
    const duplicate = await this.repository.findSubFamilyByCode(ctx.tenantId, normalizedCode);
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-SFAM-001",
        `Sub-family code '${normalizedCode}' already exists for this tenant`
      );
    }

    const family = await this.repository.findFamilyById(ctx.tenantId, body.famille_id);
    if (!family) {
      throw new AppError(404, "NOT_FOUND", "Article family not found");
    }
    if (family.statut !== "ACTIF") {
      throw new AppError(
        400,
        "ERR-FAM-INACTIVE",
        "Cannot create a sub-family under an inactive article family"
      );
    }

    const newId = crypto.randomUUID();
    const parentId = body.parent_sous_famille_id ?? null;
    const computedPath = await this.validateSubFamilyParentAndComputePath(
      ctx.tenantId,
      newId,
      family.id,
      parentId
    );

    const created = await this.repository.createSubFamily(ctx.tenantId, {
      id: newId,
      code: normalizedCode,
      famille_id: family.id,
      parent_sous_famille_id: parentId,
      path: computedPath,
      libelle_fr: body.libelle_fr.trim(),
      libelle_ar: body.libelle_ar?.trim() || null,
      remise_max_pct: body.remise_max_pct ?? null,
      description: body.description?.trim() || null,
      created_by: ctx.userId
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "ARTICLE_SUBFAMILY",
        entity_id: created.id,
        code: created.code,
        summary: {
          famille_id: created.famille_id,
          parent_sous_famille_id: created.parent_sous_famille_id,
          path: created.path
        }
      }
    });

    return toSubFamilyDto(created);
  }

  async updateSubFamily(
    ctx: CatalogActorContext,
    id: string,
    body: UpdateSubFamilyBody
  ): Promise<ArticleSubFamilyDto> {
    const existing = await this.repository.findSubFamilyById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Article sub-family not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article sub-family was modified by another request"
      );
    }

    const changedFields: string[] = [];
    let normalizedCode: string | undefined;

    if (body.code !== undefined) {
      normalizedCode = normalizeCode(body.code);
      if (normalizedCode !== existing.code) {
        const duplicate = await this.repository.findSubFamilyByCode(
          ctx.tenantId,
          normalizedCode,
          existing.id
        );
        if (duplicate) {
          throw new AppError(
            409,
            "ERR-SFAM-001",
            `Sub-family code '${normalizedCode}' already exists for this tenant`
          );
        }
        changedFields.push("code");
      }
    }

    const targetFamilyId = body.famille_id ?? existing.famille_id;
    if (body.famille_id !== undefined && body.famille_id !== existing.famille_id) {
      const targetFamily = await this.repository.findFamilyById(ctx.tenantId, body.famille_id);
      if (!targetFamily) {
        throw new AppError(404, "NOT_FOUND", "Article family not found");
      }
      const childrenCounts = await this.repository.countChildrenOfSubFamily(
        ctx.tenantId,
        existing.id,
        false
      );
      if (childrenCounts.subFamilies > 0 || childrenCounts.items > 0) {
        throw new AppError(
          409,
          "ERR-SFAM-HAS-CHILDREN",
          "Cannot change famille_id of a sub-family that has child sub-families or articles"
        );
      }
      changedFields.push("famille_id");
    }

    const targetParentId =
      body.parent_sous_famille_id !== undefined
        ? body.parent_sous_famille_id
        : existing.parent_sous_famille_id;

    let pathUpdate: { old_path: string; new_path: string } | undefined;
    if (
      body.parent_sous_famille_id !== undefined ||
      targetFamilyId !== existing.famille_id
    ) {
      const nextPath = await this.validateSubFamilyParentAndComputePath(
        ctx.tenantId,
        existing.id,
        targetFamilyId,
        targetParentId,
        existing
      );
      if (targetParentId !== existing.parent_sous_famille_id) {
        changedFields.push("parent_sous_famille_id");
      }
      if (nextPath !== existing.path) {
        pathUpdate = {
          old_path: existing.path,
          new_path: nextPath
        };
        changedFields.push("path");
      }
    }

    if (body.libelle_fr !== undefined && body.libelle_fr.trim() !== existing.libelle_fr) {
      changedFields.push("libelle_fr");
    }
    if (body.libelle_ar !== undefined && (body.libelle_ar?.trim() || null) !== existing.libelle_ar) {
      changedFields.push("libelle_ar");
    }
    if (body.remise_max_pct !== undefined && body.remise_max_pct !== existing.remise_max_pct) {
      changedFields.push("remise_max_pct");
    }
    if (
      body.description !== undefined &&
      (body.description?.trim() || null) !== existing.description
    ) {
      changedFields.push("description");
    }

    const updated = await this.repository.updateSubFamily(ctx.tenantId, id, {
      ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
      ...(body.famille_id !== undefined ? { famille_id: body.famille_id } : {}),
      ...(body.parent_sous_famille_id !== undefined
        ? { parent_sous_famille_id: body.parent_sous_famille_id }
        : {}),
      ...(pathUpdate !== undefined ? { path_update: pathUpdate } : {}),
      ...(body.libelle_fr !== undefined ? { libelle_fr: body.libelle_fr.trim() } : {}),
      ...(body.libelle_ar !== undefined ? { libelle_ar: body.libelle_ar?.trim() || null } : {}),
      ...(body.remise_max_pct !== undefined ? { remise_max_pct: body.remise_max_pct } : {}),
      ...(body.description !== undefined
        ? { description: body.description?.trim() || null }
        : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article sub-family was modified by another request"
      );
    }

    if (changedFields.length > 0) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.updated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "ARTICLE_SUBFAMILY",
          entity_id: updated.id,
          code: updated.code,
          changed_fields: changedFields,
          version_lock: updated.version_lock
        }
      });
    }

    return toSubFamilyDto(updated);
  }

  async updateSubFamilyStatus(
    ctx: CatalogActorContext,
    id: string,
    body: UpdateActiveStatusBody
  ): Promise<ArticleSubFamilyDto> {
    const existing = await this.repository.findSubFamilyById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Article sub-family not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article sub-family was modified by another request"
      );
    }

    if (body.statut === "INACTIF") {
      const activeCounts = await this.repository.countChildrenOfSubFamily(ctx.tenantId, id, true);
      if (activeCounts.subFamilies > 0 || activeCounts.items > 0) {
        throw new AppError(
          409,
          "ERR-SFAM-002",
          "Cannot deactivate a sub-family that still has active child sub-families or active articles"
        );
      }
    }

    const updated = await this.repository.updateSubFamilyStatus(
      ctx.tenantId,
      id,
      body.statut,
      ctx.userId,
      body.version_lock
    );
    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article sub-family was modified by another request"
      );
    }

    if (existing.statut !== updated.statut) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.status_changed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "ARTICLE_SUBFAMILY",
          entity_id: updated.id,
          code: updated.code,
          previous_status: existing.statut,
          new_status: updated.statut
        }
      });
    }

    return toSubFamilyDto(updated);
  }

  // ==========================================================================
  // Items (Articles / Services — No Price / No VAT)
  // ==========================================================================
  async listItems(
    ctx: CatalogActorContext,
    query: ListItemsQuery = {}
  ): Promise<ArticleServiceDto[]> {
    const search = query.q ?? query.search;
    const rows = await this.repository.findAllItemsByTenant(ctx.tenantId, {
      ...(query.famille_id ? { famille_id: query.famille_id } : {}),
      ...(query.sous_famille_id ? { sous_famille_id: query.sous_famille_id } : {}),
      ...(query.marque_id ? { marque_id: query.marque_id } : {}),
      ...(query.modele_id ? { modele_id: query.modele_id } : {}),
      ...(query.statut ? { statut: query.statut } : {})
    });
    return rows
      .filter((item) =>
        matchesSearchText(search, [item.code, item.designation_fr, item.designation_ar])
      )
      .map(toItemDto);
  }

  async getItemById(ctx: CatalogActorContext, id: string): Promise<ArticleServiceDto> {
    const record = await this.repository.findItemById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Article not found");
    }
    return toItemDto(record);
  }

  private async validateFamilyAndSubFamilyCoherence(
    tenantId: string,
    familleId: string,
    sousFamilleId: string
  ): Promise<void> {
    const [family, subFamily] = await Promise.all([
      this.repository.findFamilyById(tenantId, familleId),
      this.repository.findSubFamilyById(tenantId, sousFamilleId)
    ]);

    if (!family) {
      throw new AppError(404, "NOT_FOUND", "Article family not found");
    }
    if (!subFamily) {
      throw new AppError(404, "NOT_FOUND", "Article sub-family not found");
    }
    if (subFamily.famille_id !== family.id) {
      throw new AppError(
        400,
        "ERR-ART-FAMILY-MISMATCH",
        "sous_famille_id does not belong to the specified famille_id"
      );
    }
  }

  private async validateLinkedElements(
    tenantId: string,
    elementsLiesIds: string[],
    currentItemId?: string
  ): Promise<string[]> {
    const uniqueIds = Array.from(new Set(elementsLiesIds));
    if (currentItemId && uniqueIds.includes(currentItemId)) {
      throw new AppError(
        400,
        "ERR-ART-SELF-LINK",
        "An article cannot reference itself in elements_lies_ids"
      );
    }
    if (uniqueIds.length === 0) return [];

    const found = await this.repository.findItemsByIds(tenantId, uniqueIds);
    if (found.length !== uniqueIds.length) {
      throw new AppError(
        404,
        "NOT_FOUND",
        "One or more linked articles in elements_lies_ids were not found in this tenant"
      );
    }
    return uniqueIds;
  }

  private async validateBrandAndModelHierarchy(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null
  ): Promise<void> {
    if (modeleId !== null && marqueId === null) {
      throw new AppError(
        400,
        "ERR-ART-MODEL-REQUIRES-BRAND",
        "modele_id requires marque_id to be specified"
      );
    }

    if (marqueId !== null) {
      await this.validateVocabularyOfType(
        tenantId,
        marqueId,
        VOCAB_TYPE_MARQUE,
        "ERR-ART-INVALID-BRAND",
        "marque_id"
      );

      if (
        this.repository.countHierarchyChildrenByParentAndTypeCode &&
        this.repository.hasHierarchyLink
      ) {
        const brandChildrenCount = await this.repository.countHierarchyChildrenByParentAndTypeCode(
          tenantId,
          typeArticleId,
          VOCAB_TYPE_MARQUE
        );
        if (brandChildrenCount > 0) {
          const linked = await this.repository.hasHierarchyLink(tenantId, typeArticleId, marqueId);
          if (!linked) {
            throw new AppError(
              400,
              "ERR-ART-BRAND-HIERARCHY-MISMATCH",
              "marque_id is not linked as a child of type_article_id in vocabulary hierarchy"
            );
          }
        }
      }
    }

    if (modeleId !== null && marqueId !== null) {
      await this.validateVocabularyOfType(
        tenantId,
        modeleId,
        VOCAB_TYPE_MODELE,
        "ERR-ART-INVALID-MODEL",
        "modele_id"
      );

      if (this.repository.hasHierarchyLink) {
        const linked = await this.repository.hasHierarchyLink(tenantId, marqueId, modeleId);
        if (!linked) {
          throw new AppError(
            400,
            "ERR-ART-MODEL-HIERARCHY-MISMATCH",
            "modele_id is not linked as a child of marque_id in vocabulary hierarchy"
          );
        }
      }
    }
  }

  private async validateAndNormalizeCharacteristics(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null,
    inputs: readonly ArticleCharacteristicInput[]
  ): Promise<ArticleCharacteristicWriteInput[]> {
    if (!this.characteristicProfilesService) {
      return [];
    }

    const resolved = await this.characteristicProfilesService.resolveByAxes(
      tenantId,
      typeArticleId,
      marqueId,
      modeleId
    );

    if (resolved.lignes.length === 0) {
      return [];
    }

    const inputByCharTypeId = new Map<string, ArticleCharacteristicInput>();
    for (const item of inputs) {
      inputByCharTypeId.set(item.type_caracteristique_id, item);
    }

    const normalized: ArticleCharacteristicWriteInput[] = [];

    for (const line of resolved.lignes) {
      const submitted = inputByCharTypeId.get(line.type_caracteristique_id);

      if (line.saisie_libre) {
        const textVal = submitted?.valeur_texte?.trim() || null;
        if (line.obligatoire && !textVal) {
          throw new AppError(
            400,
            "ERR-ART-CHAR-REQUIRED",
            `Characteristic '${line.type_caracteristique.code}' is required`
          );
        }
        if (textVal !== null) {
          normalized.push({
            type_caracteristique_id: line.type_caracteristique_id,
            valeur_texte: textVal,
            valeur_vocabulaire_id: null
          });
        }
      } else {
        const vocabId = submitted?.valeur_vocabulaire_id ?? null;
        if (line.obligatoire && !vocabId) {
          throw new AppError(
            400,
            "ERR-ART-CHAR-REQUIRED",
            `Characteristic '${line.type_caracteristique.code}' is required`
          );
        }
        if (vocabId !== null) {
          const vocab = await this.repository.findVocabularyById(tenantId, vocabId);
          if (!vocab) {
            throw new AppError(404, "NOT_FOUND", "Characteristic vocabulary value not found");
          }
          if (
            vocab.statut !== "ACTIF" ||
            (vocab.type_vocabulaire_id !== undefined &&
              vocab.type_vocabulaire_id !== line.type_vocabulaire_id)
          ) {
            throw new AppError(
              400,
              "ERR-ART-CHAR-INVALID-VOCAB",
              `valeur_vocabulaire_id does not belong to the configured vocabulary type for '${line.type_caracteristique.code}'`
            );
          }
          normalized.push({
            type_caracteristique_id: line.type_caracteristique_id,
            valeur_texte: null,
            valeur_vocabulaire_id: vocabId
          });
        }
      }
    }

    return normalized;
  }

  async createItem(ctx: CatalogActorContext, body: CreateItemBody): Promise<ArticleServiceDto> {
    const normalizedCode = normalizeCode(body.code);
    const duplicate = await this.repository.findItemByCode(ctx.tenantId, normalizedCode);
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-ART-001",
        `Article code '${normalizedCode}' already exists for this tenant`
      );
    }

    await this.validateFamilyAndSubFamilyCoherence(
      ctx.tenantId,
      body.famille_id,
      body.sous_famille_id
    );
    await this.validateVocabularyOfType(
      ctx.tenantId,
      body.type_article_id,
      VOCAB_TYPE_ARTICLE,
      "ERR-ART-INVALID-TYPE",
      "type_article_id"
    );

    const marqueId = body.marque_id ?? null;
    const modeleId = body.modele_id ?? null;
    await this.validateBrandAndModelHierarchy(ctx.tenantId, body.type_article_id, marqueId, modeleId);

    const validatedCharacteristics = await this.validateAndNormalizeCharacteristics(
      ctx.tenantId,
      body.type_article_id,
      marqueId,
      modeleId,
      body.caracteristiques ?? []
    );

    await this.validateVocabularyOfType(
      ctx.tenantId,
      body.unite_id,
      VOCAB_TYPE_UNITE_MESURE,
      "ERR-ART-INVALID-UNIT",
      "unite_id"
    );
    const indexEntityId = body.type_entite_indexation_id ?? null;
    if (indexEntityId !== null) {
      await this.validateVocabularyOfType(
        ctx.tenantId,
        indexEntityId,
        VOCAB_TYPE_ENTITE,
        "ERR-ART-INVALID-INDEX-TYPE",
        "type_entite_indexation_id"
      );
    }

    const linkedIds = await this.validateLinkedElements(ctx.tenantId, body.elements_lies_ids);

    const created = await this.repository.createItem(ctx.tenantId, {
      code: normalizedCode,
      type_article_id: body.type_article_id,
      marque_id: marqueId,
      modele_id: modeleId,
      designation_fr: body.designation_fr.trim(),
      designation_ar: body.designation_ar?.trim() || null,
      famille_id: body.famille_id,
      sous_famille_id: body.sous_famille_id,
      unite_id: body.unite_id,
      type_entite_indexation_id: indexEntityId,
      soumis_fodec: body.soumis_fodec,
      prix_verrouille_facture: body.prix_verrouille_facture,
      elements_lies_ids: linkedIds,
      mode_gestion_stock: body.mode_gestion_stock ?? "NON_STOCKE",
      politique_stock_negatif: body.politique_stock_negatif ?? "HERITE_TENANT",
      seuil_alerte_stock: body.seuil_alerte_stock ?? null,
      stock_securite: body.stock_securite ?? null,
      caracteristiques: validatedCharacteristics,
      created_by: ctx.userId
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "ARTICLE_SERVICE",
        entity_id: created.id,
        code: created.code,
        summary: {
          famille_id: created.famille_id,
          sous_famille_id: created.sous_famille_id,
          type_article_id: created.type_article_id,
          unite_id: created.unite_id,
          type_entite_indexation_id: created.type_entite_indexation_id,
          soumis_fodec: created.soumis_fodec
        }
      }
    });

    return toItemDto(created);
  }

  async updateItem(
    ctx: CatalogActorContext,
    id: string,
    body: UpdateItemBody
  ): Promise<ArticleServiceDto> {
    const existing = await this.repository.findItemById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Article not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article was modified by another request"
      );
    }

    const changedFields: string[] = [];
    let normalizedCode: string | undefined;

    if (body.code !== undefined) {
      normalizedCode = normalizeCode(body.code);
      if (normalizedCode !== existing.code) {
        const duplicate = await this.repository.findItemByCode(
          ctx.tenantId,
          normalizedCode,
          existing.id
        );
        if (duplicate) {
          throw new AppError(
            409,
            "ERR-ART-001",
            `Article code '${normalizedCode}' already exists for this tenant`
          );
        }
        changedFields.push("code");
      }
    }

    const nextFamilyId = body.famille_id ?? existing.famille_id;
    const nextSubFamilyId = body.sous_famille_id ?? existing.sous_famille_id;
    if (
      nextFamilyId !== existing.famille_id ||
      nextSubFamilyId !== existing.sous_famille_id
    ) {
      await this.validateFamilyAndSubFamilyCoherence(ctx.tenantId, nextFamilyId, nextSubFamilyId);
      if (nextFamilyId !== existing.famille_id) changedFields.push("famille_id");
      if (nextSubFamilyId !== existing.sous_famille_id) changedFields.push("sous_famille_id");
    }

    const nextTypeArticleId = body.type_article_id ?? existing.type_article_id;
    const nextMarqueId =
      body.marque_id !== undefined ? body.marque_id : (existing.marque_id ?? null);
    const nextModeleId =
      body.modele_id !== undefined ? body.modele_id : (existing.modele_id ?? null);

    if (body.type_article_id !== undefined && body.type_article_id !== existing.type_article_id) {
      await this.validateVocabularyOfType(
        ctx.tenantId,
        body.type_article_id,
        VOCAB_TYPE_ARTICLE,
        "ERR-ART-INVALID-TYPE",
        "type_article_id"
      );
      changedFields.push("type_article_id");
    }

    const axesChanged =
      nextTypeArticleId !== existing.type_article_id ||
      nextMarqueId !== (existing.marque_id ?? null) ||
      nextModeleId !== (existing.modele_id ?? null);

    if (axesChanged) {
      await this.validateBrandAndModelHierarchy(
        ctx.tenantId,
        nextTypeArticleId,
        nextMarqueId,
        nextModeleId
      );
      if (nextMarqueId !== (existing.marque_id ?? null)) changedFields.push("marque_id");
      if (nextModeleId !== (existing.modele_id ?? null)) changedFields.push("modele_id");
    }

    let validatedCharacteristics: ArticleCharacteristicWriteInput[] | undefined;
    if (body.caracteristiques !== undefined || axesChanged) {
      const charInputs: ArticleCharacteristicInput[] =
        body.caracteristiques ??
        (existing.caracteristiques ?? []).map((c) => ({
          type_caracteristique_id: c.type_caracteristique_id,
          valeur_texte: c.valeur_texte,
          valeur_vocabulaire_id: c.valeur_vocabulaire_id
        }));
      validatedCharacteristics = await this.validateAndNormalizeCharacteristics(
        ctx.tenantId,
        nextTypeArticleId,
        nextMarqueId,
        nextModeleId,
        charInputs
      );
      if (body.caracteristiques !== undefined) {
        changedFields.push("caracteristiques");
      }
    }

    if (body.unite_id !== undefined && body.unite_id !== existing.unite_id) {
      await this.validateVocabularyOfType(
        ctx.tenantId,
        body.unite_id,
        VOCAB_TYPE_UNITE_MESURE,
        "ERR-ART-INVALID-UNIT",
        "unite_id"
      );
      changedFields.push("unite_id");
    }

    if (
      body.type_entite_indexation_id !== undefined &&
      body.type_entite_indexation_id !== existing.type_entite_indexation_id
    ) {
      if (body.type_entite_indexation_id !== null) {
        await this.validateVocabularyOfType(
          ctx.tenantId,
          body.type_entite_indexation_id,
          VOCAB_TYPE_ENTITE,
          "ERR-ART-INVALID-INDEX-TYPE",
          "type_entite_indexation_id"
        );
      }
      changedFields.push("type_entite_indexation_id");
    }

    let validatedLinkedIds: string[] | undefined;
    if (body.elements_lies_ids !== undefined) {
      validatedLinkedIds = await this.validateLinkedElements(
        ctx.tenantId,
        body.elements_lies_ids,
        existing.id
      );
      if (JSON.stringify(validatedLinkedIds) !== JSON.stringify(existing.elements_lies_ids)) {
        changedFields.push("elements_lies_ids");
      }
    }

    if (
      body.designation_fr !== undefined &&
      body.designation_fr.trim() !== existing.designation_fr
    ) {
      changedFields.push("designation_fr");
    }
    if (
      body.designation_ar !== undefined &&
      (body.designation_ar?.trim() || null) !== existing.designation_ar
    ) {
      changedFields.push("designation_ar");
    }
    if (body.soumis_fodec !== undefined && body.soumis_fodec !== existing.soumis_fodec) {
      changedFields.push("soumis_fodec");
    }
    if (
      body.prix_verrouille_facture !== undefined &&
      body.prix_verrouille_facture !== existing.prix_verrouille_facture
    ) {
      changedFields.push("prix_verrouille_facture");
    }
    if (
      body.mode_gestion_stock !== undefined &&
      body.mode_gestion_stock !== (existing.mode_gestion_stock ?? "NON_STOCKE")
    ) {
      changedFields.push("mode_gestion_stock");
    }
    if (
      body.politique_stock_negatif !== undefined &&
      body.politique_stock_negatif !== (existing.politique_stock_negatif ?? "HERITE_TENANT")
    ) {
      changedFields.push("politique_stock_negatif");
    }
    if (
      body.seuil_alerte_stock !== undefined &&
      body.seuil_alerte_stock !== (existing.seuil_alerte_stock ?? null)
    ) {
      changedFields.push("seuil_alerte_stock");
    }
    if (
      body.stock_securite !== undefined &&
      body.stock_securite !== (existing.stock_securite ?? null)
    ) {
      changedFields.push("stock_securite");
    }

    const updated = await this.repository.updateItem(ctx.tenantId, id, {
      ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
      ...(body.type_article_id !== undefined ? { type_article_id: body.type_article_id } : {}),
      ...(body.marque_id !== undefined ? { marque_id: body.marque_id } : {}),
      ...(body.modele_id !== undefined ? { modele_id: body.modele_id } : {}),
      ...(body.designation_fr !== undefined
        ? { designation_fr: body.designation_fr.trim() }
        : {}),
      ...(body.designation_ar !== undefined
        ? { designation_ar: body.designation_ar?.trim() || null }
        : {}),
      ...(body.famille_id !== undefined ? { famille_id: body.famille_id } : {}),
      ...(body.sous_famille_id !== undefined ? { sous_famille_id: body.sous_famille_id } : {}),
      ...(body.mode_gestion_stock !== undefined
        ? { mode_gestion_stock: body.mode_gestion_stock }
        : {}),
      ...(body.politique_stock_negatif !== undefined
        ? { politique_stock_negatif: body.politique_stock_negatif }
        : {}),
      ...(body.seuil_alerte_stock !== undefined
        ? { seuil_alerte_stock: body.seuil_alerte_stock }
        : {}),
      ...(body.stock_securite !== undefined ? { stock_securite: body.stock_securite } : {}),
      ...(body.unite_id !== undefined ? { unite_id: body.unite_id } : {}),
      ...(body.type_entite_indexation_id !== undefined
        ? { type_entite_indexation_id: body.type_entite_indexation_id }
        : {}),
      ...(body.soumis_fodec !== undefined ? { soumis_fodec: body.soumis_fodec } : {}),
      ...(body.prix_verrouille_facture !== undefined
        ? { prix_verrouille_facture: body.prix_verrouille_facture }
        : {}),
      ...(validatedLinkedIds !== undefined ? { elements_lies_ids: validatedLinkedIds } : {}),
      ...(validatedCharacteristics !== undefined
        ? { caracteristiques: validatedCharacteristics }
        : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article was modified by another request"
      );
    }

    if (changedFields.length > 0) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.updated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "ARTICLE_SERVICE",
          entity_id: updated.id,
          code: updated.code,
          changed_fields: changedFields,
          version_lock: updated.version_lock
        }
      });
    }

    return toItemDto(updated);
  }

  async updateItemStatus(
    ctx: CatalogActorContext,
    id: string,
    body: UpdateItemStatusBody
  ): Promise<ArticleServiceDto> {
    const existing = await this.repository.findItemById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Article not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article was modified by another request"
      );
    }

    const updated = await this.repository.updateItemStatus(
      ctx.tenantId,
      id,
      body.statut,
      ctx.userId,
      body.version_lock
    );
    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Article was modified by another request"
      );
    }

    if (existing.statut !== updated.statut) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.status_changed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "ARTICLE_SERVICE",
          entity_id: updated.id,
          code: updated.code,
          previous_status: existing.statut,
          new_status: updated.statut
        }
      });
    }

    return toItemDto(updated);
  }
}
