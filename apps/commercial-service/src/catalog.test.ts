import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type { ActiveStatus, ArticleStatus } from "./generated/prisma/index.js";
import type {
  ArticleFamilyRecord,
  ArticleServiceRecord,
  ArticleSubFamilyRecord,
  CatalogRepository,
  CatalogVatLookup,
  CatalogVocabularyLookup,
  CreateFamilyRepoInput,
  CreateItemRepoInput,
  CreateSubFamilyRepoInput,
  UpdateFamilyRepoInput,
  UpdateItemRepoInput,
  UpdateSubFamilyRepoInput
} from "./modules/catalog/catalog.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

// Seeded vocabularies & VAT IDs
const NATURE_SERVICE_A = "30000000-0000-4000-8000-000000000010";
const NATURE_BIEN_A = "30000000-0000-4000-8000-000000000011";
const NATURE_SERVICE_B = "30000000-0000-4000-8000-000000000012";

const TYPE_ART_SERVICE_A = "30000000-0000-4000-8000-000000000020";
const UNIT_JOUR_A = "30000000-0000-4000-8000-000000000030";
const UNIT_INACTIVE_A = "30000000-0000-4000-8000-000000000031";
const UNIT_JOUR_B = "30000000-0000-4000-8000-000000000032";
const ENTITY_DR_A = "30000000-0000-4000-8000-000000000040";
const VOCAB_MARQUE_A = "30000000-0000-4000-8000-000000000050";

const VAT_19_A = "40000000-0000-4000-8000-000000000001";
const VAT_INACTIVE_A = "40000000-0000-4000-8000-000000000002";
const VAT_19_B = "40000000-0000-4000-8000-000000000003";

class InMemoryCatalogRepository implements CatalogRepository {
  private readonly vocabs = new Map<string, { tenantId: string; record: CatalogVocabularyLookup }>();
  private readonly vatRates = new Map<string, { tenantId: string; record: CatalogVatLookup }>();
  private readonly families = new Map<string, ArticleFamilyRecord>();
  private readonly subFamilies = new Map<string, ArticleSubFamilyRecord>();
  private readonly items = new Map<string, ArticleServiceRecord>();

  seedVocab(tenantId: string, record: CatalogVocabularyLookup): void {
    this.vocabs.set(record.id, { tenantId, record });
  }

  seedVat(tenantId: string, record: CatalogVatLookup): void {
    this.vatRates.set(record.id, { tenantId, record });
  }

  async findVocabularyById(
    tenantId: string,
    vocabularyId: string
  ): Promise<CatalogVocabularyLookup | null> {
    const entry = this.vocabs.get(vocabularyId);
    if (!entry || entry.tenantId !== tenantId) return null;
    return entry.record;
  }

  async findVatRateById(tenantId: string, vatRateId: string): Promise<CatalogVatLookup | null> {
    const entry = this.vatRates.get(vatRateId);
    if (!entry || entry.tenantId !== tenantId) return null;
    return entry.record;
  }

  // Families
  async findAllFamiliesByTenant(tenantId: string): Promise<ArticleFamilyRecord[]> {
    return Array.from(this.families.values()).filter((f) => f.tenant_id === tenantId);
  }

  async findFamilyById(tenantId: string, id: string): Promise<ArticleFamilyRecord | null> {
    const f = this.families.get(id);
    if (!f || f.tenant_id !== tenantId) return null;
    return f;
  }

  async findFamilyByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ArticleFamilyRecord | null> {
    for (const f of this.families.values()) {
      if (f.tenant_id === tenantId && f.code === normalizedCode && f.id !== excludeId) {
        return f;
      }
    }
    return null;
  }

  async countActiveChildrenOfFamily(
    tenantId: string,
    familyId: string
  ): Promise<{ activeSubFamilies: number; activeItems: number }> {
    const activeSubFamilies = Array.from(this.subFamilies.values()).filter(
      (sf) => sf.tenant_id === tenantId && sf.famille_id === familyId && sf.statut === "ACTIF"
    ).length;
    const activeItems = Array.from(this.items.values()).filter(
      (i) => i.tenant_id === tenantId && i.famille_id === familyId && i.statut === "ACTIF"
    ).length;
    return { activeSubFamilies, activeItems };
  }

  async createFamily(
    tenantId: string,
    input: CreateFamilyRepoInput
  ): Promise<ArticleFamilyRecord> {
    const nature = this.vocabs.get(input.nature_id)!.record;
    const vat = this.vatRates.get(input.tva_defaut_id)!.record;
    const now = new Date();
    const record: ArticleFamilyRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      code: input.code,
      libelle_fr: input.libelle_fr,
      libelle_ar: input.libelle_ar,
      nature_id: input.nature_id,
      nature: {
        id: nature.id,
        code: nature.code,
        libelle_fr: nature.libelle_fr,
        libelle_ar: nature.libelle_ar
      },
      tva_defaut_id: input.tva_defaut_id,
      tva_defaut: {
        id: vat.id,
        code: vat.code,
        taux: vat.taux,
        libelle: vat.libelle,
        libelle_ar: vat.libelle_ar
      },
      compte_produit: input.compte_produit,
      axe_analytique_code: input.axe_analytique_code,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.families.set(record.id, record);
    return record;
  }

  async updateFamily(
    tenantId: string,
    id: string,
    input: UpdateFamilyRepoInput
  ): Promise<ArticleFamilyRecord | null> {
    const existing = await this.findFamilyById(tenantId, id);
    if (!existing) return null;
    if (
      input.expected_version_lock !== undefined &&
      existing.version_lock !== input.expected_version_lock
    ) {
      return null;
    }
    const nextNatureId = input.nature_id ?? existing.nature_id;
    const nextVatId = input.tva_defaut_id ?? existing.tva_defaut_id;
    const nature = this.vocabs.get(nextNatureId)?.record;
    const vat = this.vatRates.get(nextVatId)?.record;
    const updated: ArticleFamilyRecord = {
      ...existing,
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
      ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
      nature_id: nextNatureId,
      nature: nature
        ? {
            id: nature.id,
            code: nature.code,
            libelle_fr: nature.libelle_fr,
            libelle_ar: nature.libelle_ar
          }
        : existing.nature,
      tva_defaut_id: nextVatId,
      tva_defaut: vat
        ? {
            id: vat.id,
            code: vat.code,
            taux: vat.taux,
            libelle: vat.libelle,
            libelle_ar: vat.libelle_ar
          }
        : existing.tva_defaut,
      ...(input.compte_produit !== undefined ? { compte_produit: input.compte_produit } : {}),
      ...(input.axe_analytique_code !== undefined
        ? { axe_analytique_code: input.axe_analytique_code }
        : {}),
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.families.set(id, updated);
    return updated;
  }

  async updateFamilyStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ArticleFamilyRecord | null> {
    const existing = await this.findFamilyById(tenantId, id);
    if (!existing) return null;
    if (expectedVersionLock !== undefined && existing.version_lock !== expectedVersionLock) {
      return null;
    }
    const updated: ArticleFamilyRecord = {
      ...existing,
      statut,
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.families.set(id, updated);
    return updated;
  }

  // Sub-Families
  async findAllSubFamiliesByTenant(
    tenantId: string,
    familleId?: string
  ): Promise<ArticleSubFamilyRecord[]> {
    return Array.from(this.subFamilies.values()).filter(
      (sf) => sf.tenant_id === tenantId && (!familleId || sf.famille_id === familleId)
    );
  }

  async findSubFamilyById(tenantId: string, id: string): Promise<ArticleSubFamilyRecord | null> {
    const sf = this.subFamilies.get(id);
    if (!sf || sf.tenant_id !== tenantId) return null;
    return sf;
  }

  async findSubFamilyByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ArticleSubFamilyRecord | null> {
    for (const sf of this.subFamilies.values()) {
      if (sf.tenant_id === tenantId && sf.code === normalizedCode && sf.id !== excludeId) {
        return sf;
      }
    }
    return null;
  }

  async countChildrenOfSubFamily(
    tenantId: string,
    subFamilyId: string,
    onlyActive: boolean
  ): Promise<{ subFamilies: number; items: number }> {
    const subFamilies = Array.from(this.subFamilies.values()).filter(
      (sf) =>
        sf.tenant_id === tenantId &&
        sf.parent_sous_famille_id === subFamilyId &&
        (!onlyActive || sf.statut === "ACTIF")
    ).length;
    const items = Array.from(this.items.values()).filter(
      (i) =>
        i.tenant_id === tenantId &&
        i.sous_famille_id === subFamilyId &&
        (!onlyActive || i.statut === "ACTIF")
    ).length;
    return { subFamilies, items };
  }

  async createSubFamily(
    tenantId: string,
    input: CreateSubFamilyRepoInput
  ): Promise<ArticleSubFamilyRecord> {
    const now = new Date();
    const record: ArticleSubFamilyRecord = {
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
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.subFamilies.set(record.id, record);
    return record;
  }

  async updateSubFamily(
    tenantId: string,
    id: string,
    input: UpdateSubFamilyRepoInput
  ): Promise<ArticleSubFamilyRecord | null> {
    const existing = await this.findSubFamilyById(tenantId, id);
    if (!existing) return null;
    if (
      input.expected_version_lock !== undefined &&
      existing.version_lock !== input.expected_version_lock
    ) {
      return null;
    }

    const updated: ArticleSubFamilyRecord = {
      ...existing,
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
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.subFamilies.set(id, updated);

    if (input.path_update && input.path_update.old_path !== input.path_update.new_path) {
      for (const [descId, desc] of this.subFamilies.entries()) {
        if (
          desc.tenant_id === tenantId &&
          descId !== id &&
          desc.path.startsWith(input.path_update.old_path)
        ) {
          const suffix = desc.path.slice(input.path_update.old_path.length);
          this.subFamilies.set(descId, {
            ...desc,
            path: `${input.path_update.new_path}${suffix}`,
            updated_at: new Date()
          });
        }
      }
    }

    return updated;
  }

  async updateSubFamilyStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ArticleSubFamilyRecord | null> {
    const existing = await this.findSubFamilyById(tenantId, id);
    if (!existing) return null;
    if (expectedVersionLock !== undefined && existing.version_lock !== expectedVersionLock) {
      return null;
    }
    const updated: ArticleSubFamilyRecord = {
      ...existing,
      statut,
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.subFamilies.set(id, updated);
    return updated;
  }

  // Items
  async findAllItemsByTenant(
    tenantId: string,
    filter: { famille_id?: string; sous_famille_id?: string; statut?: ArticleStatus } = {}
  ): Promise<ArticleServiceRecord[]> {
    return Array.from(this.items.values()).filter((item) => {
      if (item.tenant_id !== tenantId) return false;
      if (filter.famille_id && item.famille_id !== filter.famille_id) return false;
      if (filter.sous_famille_id && item.sous_famille_id !== filter.sous_famille_id) return false;
      if (filter.statut && item.statut !== filter.statut) return false;
      return true;
    });
  }

  async findItemById(tenantId: string, id: string): Promise<ArticleServiceRecord | null> {
    const item = this.items.get(id);
    if (!item || item.tenant_id !== tenantId) return null;
    return item;
  }

  async findItemByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ArticleServiceRecord | null> {
    for (const item of this.items.values()) {
      if (item.tenant_id === tenantId && item.code === normalizedCode && item.id !== excludeId) {
        return item;
      }
    }
    return null;
  }

  async findItemsByIds(tenantId: string, ids: string[]): Promise<ArticleServiceRecord[]> {
    const idSet = new Set(ids);
    return Array.from(this.items.values()).filter(
      (item) => item.tenant_id === tenantId && idSet.has(item.id)
    );
  }

  async createItem(tenantId: string, input: CreateItemRepoInput): Promise<ArticleServiceRecord> {
    const typeArt = this.vocabs.get(input.type_article_id)!.record;
    const unit = this.vocabs.get(input.unite_id)!.record;
    const indexEnt = input.type_entite_indexation_id
      ? (this.vocabs.get(input.type_entite_indexation_id)?.record ?? null)
      : null;
    const now = new Date();
    const record: ArticleServiceRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      code: input.code,
      type_article_id: input.type_article_id,
      type_article: {
        id: typeArt.id,
        code: typeArt.code,
        libelle_fr: typeArt.libelle_fr,
        libelle_ar: typeArt.libelle_ar
      },
      designation_fr: input.designation_fr,
      designation_ar: input.designation_ar,
      famille_id: input.famille_id,
      sous_famille_id: input.sous_famille_id,
      unite_id: input.unite_id,
      unite: {
        id: unit.id,
        code: unit.code,
        libelle_fr: unit.libelle_fr,
        libelle_ar: unit.libelle_ar
      },
      type_entite_indexation_id: input.type_entite_indexation_id,
      type_entite_indexation: indexEnt
        ? {
            id: indexEnt.id,
            code: indexEnt.code,
            libelle_fr: indexEnt.libelle_fr,
            libelle_ar: indexEnt.libelle_ar
          }
        : null,
      soumis_fodec: input.soumis_fodec,
      prix_verrouille_facture: input.prix_verrouille_facture,
      elements_lies_ids: input.elements_lies_ids,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.items.set(record.id, record);
    return record;
  }

  async updateItem(
    tenantId: string,
    id: string,
    input: UpdateItemRepoInput
  ): Promise<ArticleServiceRecord | null> {
    const existing = await this.findItemById(tenantId, id);
    if (!existing) return null;
    if (
      input.expected_version_lock !== undefined &&
      existing.version_lock !== input.expected_version_lock
    ) {
      return null;
    }
    const nextTypeId = input.type_article_id ?? existing.type_article_id;
    const nextUnitId = input.unite_id ?? existing.unite_id;
    const nextIndexId =
      input.type_entite_indexation_id !== undefined
        ? input.type_entite_indexation_id
        : existing.type_entite_indexation_id;

    const typeArt = this.vocabs.get(nextTypeId)?.record;
    const unit = this.vocabs.get(nextUnitId)?.record;
    const indexEnt = nextIndexId ? (this.vocabs.get(nextIndexId)?.record ?? null) : null;

    const updated: ArticleServiceRecord = {
      ...existing,
      ...(input.code !== undefined ? { code: input.code } : {}),
      type_article_id: nextTypeId,
      type_article: typeArt
        ? {
            id: typeArt.id,
            code: typeArt.code,
            libelle_fr: typeArt.libelle_fr,
            libelle_ar: typeArt.libelle_ar
          }
        : existing.type_article,
      ...(input.designation_fr !== undefined ? { designation_fr: input.designation_fr } : {}),
      ...(input.designation_ar !== undefined ? { designation_ar: input.designation_ar } : {}),
      ...(input.famille_id !== undefined ? { famille_id: input.famille_id } : {}),
      ...(input.sous_famille_id !== undefined ? { sous_famille_id: input.sous_famille_id } : {}),
      unite_id: nextUnitId,
      unite: unit
        ? {
            id: unit.id,
            code: unit.code,
            libelle_fr: unit.libelle_fr,
            libelle_ar: unit.libelle_ar
          }
        : existing.unite,
      type_entite_indexation_id: nextIndexId,
      type_entite_indexation: indexEnt
        ? {
            id: indexEnt.id,
            code: indexEnt.code,
            libelle_fr: indexEnt.libelle_fr,
            libelle_ar: indexEnt.libelle_ar
          }
        : null,
      ...(input.soumis_fodec !== undefined ? { soumis_fodec: input.soumis_fodec } : {}),
      ...(input.prix_verrouille_facture !== undefined
        ? { prix_verrouille_facture: input.prix_verrouille_facture }
        : {}),
      ...(input.elements_lies_ids !== undefined
        ? { elements_lies_ids: input.elements_lies_ids }
        : {}),
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.items.set(id, updated);
    return updated;
  }

  async updateItemStatus(
    tenantId: string,
    id: string,
    statut: ArticleStatus,
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ArticleServiceRecord | null> {
    const existing = await this.findItemById(tenantId, id);
    if (!existing) return null;
    if (expectedVersionLock !== undefined && existing.version_lock !== expectedVersionLock) {
      return null;
    }
    const updated: ArticleServiceRecord = {
      ...existing,
      statut,
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.items.set(id, updated);
    return updated;
  }
}

function tenantHeaders(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

describe("Catalog Module (Lot 3A — Dynamic Vocabularies, VAT ref_tva & Price-free Articles)", () => {
  let app: FastifyInstance;
  let repo: InMemoryCatalogRepository;
  let publisher: InMemoryCommercialEventPublisher;

  beforeEach(async () => {
    repo = new InMemoryCatalogRepository();

    repo.seedVocab(TENANT_A, {
      id: NATURE_SERVICE_A,
      code: "SERVICE",
      libelle_fr: "Service",
      libelle_ar: "خدمة",
      statut: "ACTIF",
      vocabulary_type_code: "NATURE_FAMILLE"
    });
    repo.seedVocab(TENANT_A, {
      id: NATURE_BIEN_A,
      code: "BIEN",
      libelle_fr: "Bien",
      libelle_ar: "سلعة",
      statut: "ACTIF",
      vocabulary_type_code: "NATURE_FAMILLE"
    });
    repo.seedVocab(TENANT_B, {
      id: NATURE_SERVICE_B,
      code: "SERVICE",
      libelle_fr: "Service",
      libelle_ar: null,
      statut: "ACTIF",
      vocabulary_type_code: "NATURE_FAMILLE"
    });

    repo.seedVocab(TENANT_A, {
      id: TYPE_ART_SERVICE_A,
      code: "SERVICE",
      libelle_fr: "Prestation de service",
      libelle_ar: "خدمة",
      statut: "ACTIF",
      vocabulary_type_code: "TYPE_ARTICLE"
    });
    repo.seedVocab(TENANT_A, {
      id: UNIT_JOUR_A,
      code: "JOUR",
      libelle_fr: "Jour",
      libelle_ar: "يوم",
      statut: "ACTIF",
      vocabulary_type_code: "UNITE_MESURE"
    });
    repo.seedVocab(TENANT_A, {
      id: UNIT_INACTIVE_A,
      code: "OLD_U",
      libelle_fr: "Unité Inactive",
      libelle_ar: null,
      statut: "INACTIF",
      vocabulary_type_code: "UNITE_MESURE"
    });
    repo.seedVocab(TENANT_B, {
      id: UNIT_JOUR_B,
      code: "JOUR",
      libelle_fr: "Jour",
      libelle_ar: null,
      statut: "ACTIF",
      vocabulary_type_code: "UNITE_MESURE"
    });
    repo.seedVocab(TENANT_A, {
      id: ENTITY_DR_A,
      code: "DIRECTION_REGIONALE",
      libelle_fr: "Direction Régionale",
      libelle_ar: "الإدارة الجهوية",
      statut: "ACTIF",
      vocabulary_type_code: "TYPE_ENTITE"
    });
    repo.seedVocab(TENANT_A, {
      id: VOCAB_MARQUE_A,
      code: "MRQ-01",
      libelle_fr: "Marque Alpha",
      libelle_ar: null,
      statut: "ACTIF",
      vocabulary_type_code: "MARQUE"
    });

    repo.seedVat(TENANT_A, {
      id: VAT_19_A,
      code: "TVA-19",
      taux: "19.00",
      libelle: "TVA Standard 19 %",
      libelle_ar: null,
      statut: "ACTIF"
    });
    repo.seedVat(TENANT_A, {
      id: VAT_INACTIVE_A,
      code: "TVA-OLD",
      taux: "18.00",
      libelle: "Ancienne TVA",
      libelle_ar: null,
      statut: "INACTIF"
    });
    repo.seedVat(TENANT_B, {
      id: VAT_19_B,
      code: "TVA-19",
      taux: "19.00",
      libelle: "TVA 19 B",
      libelle_ar: null,
      statut: "ACTIF"
    });

    publisher = new InMemoryCommercialEventPublisher();
    app = buildApp({
      catalogRepository: repo,
      eventPublisher: publisher
    });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("validates NATURE_FAMILLE, ref_tva, tenant isolation, and code uniqueness on families", async () => {
    // Wrong vocabulary type for nature_id -> 400 ERR-FAM-INVALID-NATURE
    const badNature = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/families",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "FAM-BAD",
        libelle_fr: "Mauvaise nature",
        nature_id: VOCAB_MARQUE_A,
        tva_defaut_id: VAT_19_A,
        compte_produit: "706100"
      }
    });
    expect(badNature.statusCode).toBe(400);
    expect(badNature.json().code).toBe("ERR-FAM-INVALID-NATURE");

    // Inactive VAT -> 400 ERR-FAM-INVALID-TVA
    const badVat = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/families",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "FAM-BADVAT",
        libelle_fr: "TVA inactive",
        nature_id: NATURE_SERVICE_A,
        tva_defaut_id: VAT_INACTIVE_A,
        compte_produit: "706100"
      }
    });
    expect(badVat.statusCode).toBe(400);
    expect(badVat.json().code).toBe("ERR-FAM-INVALID-TVA");

    // Cross-tenant VAT -> 404
    const crossVat = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/families",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "FAM-CROSS",
        libelle_fr: "TVA autre tenant",
        nature_id: NATURE_SERVICE_A,
        tva_defaut_id: VAT_19_B,
        compte_produit: "706100"
      }
    });
    expect(crossVat.statusCode).toBe(404);

    // Valid creation
    const createA = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/families",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "fam-srv",
        libelle_fr: "Prestations Services",
        nature_id: NATURE_SERVICE_A,
        tva_defaut_id: VAT_19_A,
        compte_produit: "706100"
      }
    });
    expect(createA.statusCode).toBe(201);
    const famA = createA.json();
    expect(famA.code).toBe("FAM-SRV");
    expect(famA.tva_defaut.code).toBe("TVA-19");

    // Duplicate code in Tenant A -> 409
    const dupA = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/families",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "FAM-SRV",
        libelle_fr: "Doublon",
        nature_id: NATURE_SERVICE_A,
        tva_defaut_id: VAT_19_A,
        compte_produit: "706100"
      }
    });
    expect(dupA.statusCode).toBe(409);
    expect(dupA.json().code).toBe("ERR-FAM-001");

    // Same code in Tenant B -> 201
    const createB = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/families",
      headers: tenantHeaders(TENANT_B, USER_B),
      payload: {
        code: "FAM-SRV",
        libelle_fr: "Services Tenant B",
        nature_id: NATURE_SERVICE_B,
        tva_defaut_id: VAT_19_B,
        compte_produit: "706100"
      }
    });
    expect(createB.statusCode).toBe(201);
  });

  it("enforces anti-cycle and atomic path recalculation on recursive sub-families", async () => {
    const fam1 = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/catalog/families",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: {
          code: "FAM-1",
          libelle_fr: "Famille 1",
          nature_id: NATURE_SERVICE_A,
          tva_defaut_id: VAT_19_A,
          compte_produit: "706100"
        }
      })
    ).json();

    const sfA = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/catalog/sub-families",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: { code: "SF-A", famille_id: fam1.id, libelle_fr: "Sous-Famille A" }
      })
    ).json();
    const sfB = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/catalog/sub-families",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: {
          code: "SF-B",
          famille_id: fam1.id,
          parent_sous_famille_id: sfA.id,
          libelle_fr: "Sous-Famille B"
        }
      })
    ).json();
    const sfC = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/catalog/sub-families",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: {
          code: "SF-C",
          famille_id: fam1.id,
          parent_sous_famille_id: sfB.id,
          libelle_fr: "Sous-Famille C"
        }
      })
    ).json();
    const sfRoot2 = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/catalog/sub-families",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: { code: "SF-ROOT2", famille_id: fam1.id, libelle_fr: "Autre Racine" }
      })
    ).json();

    expect(sfC.path).toBe(`/${sfA.id}/${sfB.id}/${sfC.id}/`);

    // Cycle -> 400 ERR-SFAM-CYCLE
    const cycleRes = await app.inject({
      method: "PATCH",
      url: `/api/referentials/catalog/sub-families/${sfA.id}`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: { parent_sous_famille_id: sfC.id }
    });
    expect(cycleRes.statusCode).toBe(400);
    expect(cycleRes.json().code).toBe("ERR-SFAM-CYCLE");

    // Reparent SF-B under SF-ROOT2 -> updates SF-B and descendant SF-C paths atomically
    const moveRes = await app.inject({
      method: "PATCH",
      url: `/api/referentials/catalog/sub-families/${sfB.id}`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: { parent_sous_famille_id: sfRoot2.id }
    });
    expect(moveRes.statusCode).toBe(200);
    expect(moveRes.json().path).toBe(`/${sfRoot2.id}/${sfB.id}/`);

    const sfCAfter = (
      await app.inject({
        method: "GET",
        url: `/api/referentials/catalog/sub-families/${sfC.id}`,
        headers: tenantHeaders(TENANT_A, USER_A)
      })
    ).json();
    expect(sfCAfter.path).toBe(`/${sfRoot2.id}/${sfB.id}/${sfC.id}/`);
  });

  it("validates TYPE_ARTICLE, UNITE_MESURE, TYPE_ENTITE, family coherence, and omits price/VAT on articles", async () => {
    const fam1 = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/catalog/families",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: {
          code: "FAM-SRV",
          libelle_fr: "Services",
          nature_id: NATURE_SERVICE_A,
          tva_defaut_id: VAT_19_A,
          compte_produit: "706100"
        }
      })
    ).json();
    const fam2 = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/catalog/families",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: {
          code: "FAM-BIEN",
          libelle_fr: "Biens",
          nature_id: NATURE_BIEN_A,
          tva_defaut_id: VAT_19_A,
          compte_produit: "707100"
        }
      })
    ).json();
    const sf1 = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/catalog/sub-families",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: { code: "SF-AUD", famille_id: fam1.id, libelle_fr: "Audit" }
      })
    ).json();

    // Wrong TYPE_ARTICLE -> 400 ERR-ART-INVALID-TYPE
    const badType = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "ART-BAD-TYPE",
        type_article_id: VOCAB_MARQUE_A,
        designation_fr: "Type invalide",
        famille_id: fam1.id,
        sous_famille_id: sf1.id,
        unite_id: UNIT_JOUR_A
      }
    });
    expect(badType.statusCode).toBe(400);
    expect(badType.json().code).toBe("ERR-ART-INVALID-TYPE");

    // Inactive UNITE_MESURE -> 400 ERR-ART-INVALID-UNIT
    const badUnit = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "ART-BAD-UNIT",
        type_article_id: TYPE_ART_SERVICE_A,
        designation_fr: "Unité inactive",
        famille_id: fam1.id,
        sous_famille_id: sf1.id,
        unite_id: UNIT_INACTIVE_A
      }
    });
    expect(badUnit.statusCode).toBe(400);
    expect(badUnit.json().code).toBe("ERR-ART-INVALID-UNIT");

    // Cross-tenant unit -> 404
    const crossUnit = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "ART-CROSS-UNIT",
        type_article_id: TYPE_ART_SERVICE_A,
        designation_fr: "Unité autre tenant",
        famille_id: fam1.id,
        sous_famille_id: sf1.id,
        unite_id: UNIT_JOUR_B
      }
    });
    expect(crossUnit.statusCode).toBe(404);

    // Wrong TYPE_ENTITE for indexation -> 400 ERR-ART-INVALID-INDEX-TYPE
    const badIndex = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "ART-BAD-IDX",
        type_article_id: TYPE_ART_SERVICE_A,
        designation_fr: "Indexation invalide",
        famille_id: fam1.id,
        sous_famille_id: sf1.id,
        unite_id: UNIT_JOUR_A,
        type_entite_indexation_id: VOCAB_MARQUE_A
      }
    });
    expect(badIndex.statusCode).toBe(400);
    expect(badIndex.json().code).toBe("ERR-ART-INVALID-INDEX-TYPE");

    // Family / Sub-family mismatch -> 400 ERR-ART-FAMILY-MISMATCH
    const mismatch = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "ART-MISMATCH",
        type_article_id: TYPE_ART_SERVICE_A,
        designation_fr: "Incohérence",
        famille_id: fam2.id,
        sous_famille_id: sf1.id,
        unite_id: UNIT_JOUR_A
      }
    });
    expect(mismatch.statusCode).toBe(400);
    expect(mismatch.json().code).toBe("ERR-ART-FAMILY-MISMATCH");

    // Valid article creation (no price, no VAT)
    const valid = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "srv-001",
        type_article_id: TYPE_ART_SERVICE_A,
        designation_fr: "Audit Commercial",
        famille_id: fam1.id,
        sous_famille_id: sf1.id,
        unite_id: UNIT_JOUR_A,
        type_entite_indexation_id: ENTITY_DR_A,
        soumis_fodec: true,
        prix_verrouille_facture: true
      }
    });
    expect(valid.statusCode).toBe(201);
    const created = valid.json();
    expect(created.code).toBe("SRV-001");
    expect(created.type_entite_indexation.code).toBe("DIRECTION_REGIONALE");
    expect(created).not.toHaveProperty("prix_unitaire_ht");
    expect(created).not.toHaveProperty("taux_tva");

    // Tree filter by nature_id + deactivation integrity
    const treeRes = await app.inject({
      method: "GET",
      url: `/api/referentials/catalog/tree?nature_id=${NATURE_SERVICE_A}`,
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(treeRes.statusCode).toBe(200);
    expect(treeRes.json().data).toHaveLength(1);
    expect(treeRes.json().data[0].code).toBe("FAM-SRV");

    const deactFamBlocked = await app.inject({
      method: "PATCH",
      url: `/api/referentials/catalog/families/${fam1.id}/status`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: { statut: "INACTIF" }
    });
    expect(deactFamBlocked.statusCode).toBe(409);
    expect(deactFamBlocked.json().code).toBe("ERR-FAM-002");
  });
});
