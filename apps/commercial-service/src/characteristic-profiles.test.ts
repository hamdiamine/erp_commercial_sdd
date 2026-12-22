import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type {
  ArticleCharacteristicRecord,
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
import type {
  CharacteristicProfileRecord,
  CharacteristicProfilesRepository,
  CreateCharacteristicProfileData,
  ListCharacteristicProfilesFilter,
  ProfileVocabularyLookupRecord,
  ProfileVocabularySummary,
  ProfileVocabularyTypeSummary,
  UpdateCharacteristicProfileData
} from "./modules/characteristic-profiles/characteristic-profiles.repository.js";
import type { ActiveStatus } from "./modules/characteristic-profiles/characteristic-profiles.schema.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const VT_TYPE_ARTICLE_A = "00000001-0000-4000-8000-000000000001";
const VT_MARQUE_A = "00000001-0000-4000-8000-000000000002";
const VT_MODELE_A = "00000001-0000-4000-8000-000000000003";
const VT_TYPE_CHAR_A = "00000001-0000-4000-8000-000000000004";
const VT_COULEURS_A = "00000001-0000-4000-8000-000000000005";
const VT_UNITE_A = "00000001-0000-4000-8000-000000000006";
const VT_NATURE_A = "00000001-0000-4000-8000-000000000007";
const VT_COULEURS_B = "00000002-0000-4000-8000-000000000005";

const VOC_GPS_A = "10000001-0000-4000-8000-000000000001";
const VOC_TELTONIKA_A = "10000001-0000-4000-8000-000000000002";
const VOC_QUECLINK_A = "10000001-0000-4000-8000-000000000003";
const VOC_FMB920_A = "10000001-0000-4000-8000-000000000004";
const VOC_GV300_A = "10000001-0000-4000-8000-000000000005";
const VOC_FMB120_A = "10000001-0000-4000-8000-000000000006";
const VOC_CHAR_FREQ_A = "10000001-0000-4000-8000-000000000010";
const VOC_CHAR_COULEUR_A = "10000001-0000-4000-8000-000000000011";
const VOC_CHAR_IP_A = "10000001-0000-4000-8000-000000000012";
const VOC_NOIR_A = "10000001-0000-4000-8000-000000000020";
const VOC_BLANC_A = "10000001-0000-4000-8000-000000000021";
const VOC_UNITE_A = "10000001-0000-4000-8000-000000000030";
const VOC_NATURE_BIEN_A = "10000001-0000-4000-8000-000000000031";
const VOC_NOIR_B = "20000001-0000-4000-8000-000000000020";

const FAM_A = "30000001-0000-4000-8000-000000000001";
const SFAM_A = "30000001-0000-4000-8000-000000000002";
const VAT_19_A = "30000001-0000-4000-8000-000000000003";

interface InMemoryVocab {
  id: string;
  tenant_id: string;
  type_vocabulaire_id: string;
  vocabulary_type_code: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
}

class SharedInMemoryStore {
  vocabTypes = new Map<string, ProfileVocabularyTypeSummary & { tenant_id: string }>();
  vocabs = new Map<string, InMemoryVocab>();
  hierarchyLinks: Array<{ tenant_id: string; parent_id: string; child_id: string }> = [];
  profiles: CharacteristicProfileRecord[] = [];
  families: ArticleFamilyRecord[] = [];
  subFamilies: ArticleSubFamilyRecord[] = [];
  items: ArticleServiceRecord[] = [];

  constructor() {
    this.seedDefaults();
  }

  private seedDefaults(): void {
    const types: Array<ProfileVocabularyTypeSummary & { tenant_id: string }> = [
      { id: VT_TYPE_ARTICLE_A, tenant_id: TENANT_A, code: "TYPE_ARTICLE", libelle_fr: "Type d'article", libelle_ar: null },
      { id: VT_MARQUE_A, tenant_id: TENANT_A, code: "MARQUE", libelle_fr: "Marque", libelle_ar: null },
      { id: VT_MODELE_A, tenant_id: TENANT_A, code: "MODELE", libelle_fr: "Modèle", libelle_ar: null },
      { id: VT_TYPE_CHAR_A, tenant_id: TENANT_A, code: "TYPE_CARACTERISTIQUE", libelle_fr: "Type caractéristique", libelle_ar: null },
      { id: VT_COULEURS_A, tenant_id: TENANT_A, code: "COULEURS_STD", libelle_fr: "Couleurs", libelle_ar: null },
      { id: VT_UNITE_A, tenant_id: TENANT_A, code: "UNITE_MESURE", libelle_fr: "Unité", libelle_ar: null },
      { id: VT_NATURE_A, tenant_id: TENANT_A, code: "NATURE_FAMILLE", libelle_fr: "Nature", libelle_ar: null },
      { id: VT_COULEURS_B, tenant_id: TENANT_B, code: "COULEURS_STD", libelle_fr: "Couleurs B", libelle_ar: null }
    ];
    for (const t of types) this.vocabTypes.set(t.id, t);

    const vocabs: InMemoryVocab[] = [
      { id: VOC_GPS_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_TYPE_ARTICLE_A, vocabulary_type_code: "TYPE_ARTICLE", code: "EQUIPEMENT_GPS", libelle_fr: "Équipement GPS", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_TELTONIKA_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_MARQUE_A, vocabulary_type_code: "MARQUE", code: "TELTONIKA", libelle_fr: "Teltonika", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_QUECLINK_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_MARQUE_A, vocabulary_type_code: "MARQUE", code: "QUECLINK", libelle_fr: "Queclink", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_FMB920_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_MODELE_A, vocabulary_type_code: "MODELE", code: "FMB920", libelle_fr: "FMB920", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_FMB120_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_MODELE_A, vocabulary_type_code: "MODELE", code: "FMB120", libelle_fr: "FMB120", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_GV300_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_MODELE_A, vocabulary_type_code: "MODELE", code: "GV300", libelle_fr: "GV300", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_CHAR_FREQ_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_TYPE_CHAR_A, vocabulary_type_code: "TYPE_CARACTERISTIQUE", code: "FREQUENCE", libelle_fr: "Fréquence", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_CHAR_COULEUR_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_TYPE_CHAR_A, vocabulary_type_code: "TYPE_CARACTERISTIQUE", code: "COULEUR", libelle_fr: "Couleur", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_CHAR_IP_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_TYPE_CHAR_A, vocabulary_type_code: "TYPE_CARACTERISTIQUE", code: "NORME_IP", libelle_fr: "Norme IP", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_NOIR_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_COULEURS_A, vocabulary_type_code: "COULEURS_STD", code: "NOIR", libelle_fr: "Noir", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_BLANC_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_COULEURS_A, vocabulary_type_code: "COULEURS_STD", code: "BLANC", libelle_fr: "Blanc", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_UNITE_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_UNITE_A, vocabulary_type_code: "UNITE_MESURE", code: "UNITE", libelle_fr: "Unité", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_NATURE_BIEN_A, tenant_id: TENANT_A, type_vocabulaire_id: VT_NATURE_A, vocabulary_type_code: "NATURE_FAMILLE", code: "BIEN", libelle_fr: "Bien", libelle_ar: null, statut: "ACTIF" },
      { id: VOC_NOIR_B, tenant_id: TENANT_B, type_vocabulaire_id: VT_COULEURS_B, vocabulary_type_code: "COULEURS_STD", code: "NOIR_B", libelle_fr: "Noir B", libelle_ar: null, statut: "ACTIF" }
    ];
    for (const v of vocabs) this.vocabs.set(v.id, v);

    // Hierarchy: EQUIPEMENT_GPS -> TELTONIKA -> FMB920, FMB120 ; QUECLINK -> GV300 (QUECLINK not linked to GPS)
    this.hierarchyLinks.push(
      { tenant_id: TENANT_A, parent_id: VOC_GPS_A, child_id: VOC_TELTONIKA_A },
      { tenant_id: TENANT_A, parent_id: VOC_TELTONIKA_A, child_id: VOC_FMB920_A },
      { tenant_id: TENANT_A, parent_id: VOC_TELTONIKA_A, child_id: VOC_FMB120_A },
      { tenant_id: TENANT_A, parent_id: VOC_QUECLINK_A, child_id: VOC_GV300_A }
    );

    const now = new Date();
    this.families.push({
      id: FAM_A,
      tenant_id: TENANT_A,
      code: "FAM-GPS",
      libelle_fr: "GPS",
      libelle_ar: null,
      nature_id: VOC_NATURE_BIEN_A,
      nature: { id: VOC_NATURE_BIEN_A, code: "BIEN", libelle_fr: "Bien", libelle_ar: null },
      tva_defaut_id: VAT_19_A,
      tva_defaut: { id: VAT_19_A, code: "TVA-19", taux: "19.00", libelle: "TVA 19%", libelle_ar: null },
      compte_produit: "701000",
      axe_analytique_code: null,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    });
    this.subFamilies.push({
      id: SFAM_A,
      tenant_id: TENANT_A,
      code: "SF-GPS",
      famille_id: FAM_A,
      parent_sous_famille_id: null,
      path: `/${SFAM_A}/`,
      libelle_fr: "Boîtiers GPS",
      libelle_ar: null,
      remise_max_pct: null,
      description: null,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    });
  }

  getVocabSummary(id: string): ProfileVocabularySummary {
    const v = this.vocabs.get(id);
    if (!v) throw new Error(`Missing vocab ${id}`);
    return { id: v.id, code: v.code, libelle_fr: v.libelle_fr, libelle_ar: v.libelle_ar };
  }
}

class InMemoryCharacteristicProfilesRepo implements CharacteristicProfilesRepository {
  constructor(private readonly store: SharedInMemoryStore) {}

  async findManyByTenant(
    tenantId: string,
    filter: ListCharacteristicProfilesFilter
  ): Promise<{ items: CharacteristicProfileRecord[]; total: number }> {
    const filtered = this.store.profiles.filter((p) => {
      if (p.tenant_id !== tenantId) return false;
      if (filter.type_article_id && p.type_article_id !== filter.type_article_id) return false;
      if (filter.marque_id && p.marque_id !== filter.marque_id) return false;
      if (filter.modele_id && p.modele_id !== filter.modele_id) return false;
      if (filter.statut && p.statut !== filter.statut) return false;
      return true;
    });
    const start = (filter.page - 1) * filter.limit;
    return {
      items: filtered.slice(start, start + filter.limit),
      total: filtered.length
    };
  }

  async findByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<CharacteristicProfileRecord | null> {
    return this.store.profiles.find((p) => p.tenant_id === tenantId && p.id === id) ?? null;
  }

  async findByAxesAndTenant(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null
  ): Promise<CharacteristicProfileRecord | null> {
    return (
      this.store.profiles.find(
        (p) =>
          p.tenant_id === tenantId &&
          p.type_article_id === typeArticleId &&
          p.marque_id === marqueId &&
          p.modele_id === modeleId
      ) ?? null
    );
  }

  async findActiveChainForResolve(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null
  ) {
    const findActive = (m: string | null, mod: string | null) =>
      this.store.profiles.find(
        (p) =>
          p.tenant_id === tenantId &&
          p.type_article_id === typeArticleId &&
          p.marque_id === m &&
          p.modele_id === mod &&
          p.statut === "ACTIF"
      ) ?? null;

    return {
      level1: findActive(null, null),
      level2: marqueId ? findActive(marqueId, null) : null,
      level3: marqueId && modeleId ? findActive(marqueId, modeleId) : null
    };
  }

  async create(
    tenantId: string,
    data: CreateCharacteristicProfileData
  ): Promise<CharacteristicProfileRecord> {
    const now = new Date();
    const id = crypto.randomUUID();
    const record: CharacteristicProfileRecord = {
      id,
      tenant_id: tenantId,
      type_article_id: data.type_article_id,
      type_article: this.store.getVocabSummary(data.type_article_id),
      marque_id: data.marque_id,
      marque: data.marque_id ? this.store.getVocabSummary(data.marque_id) : null,
      modele_id: data.modele_id,
      modele: data.modele_id ? this.store.getVocabSummary(data.modele_id) : null,
      heriter_parent: data.heriter_parent,
      statut: "ACTIF",
      lignes: data.lignes.map((l) => {
        const vt = l.type_vocabulaire_id ? this.store.vocabTypes.get(l.type_vocabulaire_id) : null;
        return {
          id: crypto.randomUUID(),
          tenant_id: tenantId,
          profil_id: id,
          type_caracteristique_id: l.type_caracteristique_id,
          type_caracteristique: this.store.getVocabSummary(l.type_caracteristique_id),
          saisie_libre: l.saisie_libre,
          type_vocabulaire_id: l.type_vocabulaire_id,
          type_vocabulaire: vt
            ? { id: vt.id, code: vt.code, libelle_fr: vt.libelle_fr, libelle_ar: vt.libelle_ar }
            : null,
          obligatoire: l.obligatoire,
          ordre_affichage: l.ordre_affichage,
          unite_affichage: l.unite_affichage,
          inclure_designation_pdf: l.inclure_designation_pdf
        };
      }),
      created_at: now,
      created_by: data.created_by,
      updated_at: now,
      updated_by: data.created_by,
      version_lock: 1
    };
    this.store.profiles.push(record);
    return record;
  }

  async update(
    tenantId: string,
    id: string,
    data: UpdateCharacteristicProfileData
  ): Promise<CharacteristicProfileRecord> {
    const existing = this.store.profiles.find((p) => p.tenant_id === tenantId && p.id === id)!;
    if (data.type_article_id !== undefined) {
      existing.type_article_id = data.type_article_id;
      existing.type_article = this.store.getVocabSummary(data.type_article_id);
    }
    if (data.marque_id !== undefined) {
      existing.marque_id = data.marque_id;
      existing.marque = data.marque_id ? this.store.getVocabSummary(data.marque_id) : null;
    }
    if (data.modele_id !== undefined) {
      existing.modele_id = data.modele_id;
      existing.modele = data.modele_id ? this.store.getVocabSummary(data.modele_id) : null;
    }
    if (data.heriter_parent !== undefined) existing.heriter_parent = data.heriter_parent;
    if (data.lignes !== undefined) {
      existing.lignes = data.lignes.map((l) => {
        const vt = l.type_vocabulaire_id ? this.store.vocabTypes.get(l.type_vocabulaire_id) : null;
        return {
          id: crypto.randomUUID(),
          tenant_id: tenantId,
          profil_id: id,
          type_caracteristique_id: l.type_caracteristique_id,
          type_caracteristique: this.store.getVocabSummary(l.type_caracteristique_id),
          saisie_libre: l.saisie_libre,
          type_vocabulaire_id: l.type_vocabulaire_id,
          type_vocabulaire: vt
            ? { id: vt.id, code: vt.code, libelle_fr: vt.libelle_fr, libelle_ar: vt.libelle_ar }
            : null,
          obligatoire: l.obligatoire,
          ordre_affichage: l.ordre_affichage,
          unite_affichage: l.unite_affichage,
          inclure_designation_pdf: l.inclure_designation_pdf
        };
      });
    }
    existing.updated_by = data.updated_by;
    existing.updated_at = new Date();
    existing.version_lock += 1;
    return existing;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string
  ): Promise<CharacteristicProfileRecord> {
    const existing = this.store.profiles.find((p) => p.tenant_id === tenantId && p.id === id)!;
    existing.statut = statut;
    existing.updated_by = updatedBy;
    existing.version_lock += 1;
    return existing;
  }

  async findVocabularyByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<ProfileVocabularyLookupRecord | null> {
    const v = this.store.vocabs.get(id);
    if (!v || v.tenant_id !== tenantId) return null;
    return {
      id: v.id,
      code: v.code,
      libelle_fr: v.libelle_fr,
      libelle_ar: v.libelle_ar,
      statut: v.statut,
      vocabulary_type_code: v.vocabulary_type_code
    };
  }

  async findVocabularyTypeByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<ProfileVocabularyTypeSummary | null> {
    const vt = this.store.vocabTypes.get(id);
    if (!vt || vt.tenant_id !== tenantId) return null;
    return { id: vt.id, code: vt.code, libelle_fr: vt.libelle_fr, libelle_ar: vt.libelle_ar };
  }

  async findActiveVocabulariesByTypeIds(
    tenantId: string,
    typeIds: string[]
  ): Promise<Map<string, ProfileVocabularySummary[]>> {
    const map = new Map<string, ProfileVocabularySummary[]>();
    for (const v of this.store.vocabs.values()) {
      if (v.tenant_id !== tenantId || v.statut !== "ACTIF") continue;
      if (!typeIds.includes(v.type_vocabulaire_id)) continue;
      const list = map.get(v.type_vocabulaire_id) ?? [];
      list.push({ id: v.id, code: v.code, libelle_fr: v.libelle_fr, libelle_ar: v.libelle_ar });
      map.set(v.type_vocabulaire_id, list);
    }
    return map;
  }

  async countHierarchyChildrenByParentAndTypeCode(
    tenantId: string,
    parentId: string,
    childTypeCode: string
  ): Promise<number> {
    return this.store.hierarchyLinks.filter((l) => {
      if (l.tenant_id !== tenantId || l.parent_id !== parentId) return false;
      const child = this.store.vocabs.get(l.child_id);
      return child?.vocabulary_type_code === childTypeCode;
    }).length;
  }

  async hasHierarchyLink(tenantId: string, parentId: string, childId: string): Promise<boolean> {
    return this.store.hierarchyLinks.some(
      (l) => l.tenant_id === tenantId && l.parent_id === parentId && l.child_id === childId
    );
  }
}

class InMemoryCatalogRepoForChars implements CatalogRepository {
  constructor(private readonly store: SharedInMemoryStore) {}

  async findVocabularyById(
    tenantId: string,
    vocabularyId: string
  ): Promise<CatalogVocabularyLookup | null> {
    const v = this.store.vocabs.get(vocabularyId);
    if (!v || v.tenant_id !== tenantId) return null;
    return {
      id: v.id,
      code: v.code,
      libelle_fr: v.libelle_fr,
      libelle_ar: v.libelle_ar,
      statut: v.statut,
      type_vocabulaire_id: v.type_vocabulaire_id,
      vocabulary_type_code: v.vocabulary_type_code
    };
  }

  async findVatRateById(): Promise<CatalogVatLookup | null> {
    return null;
  }

  async countHierarchyChildrenByParentAndTypeCode(
    tenantId: string,
    parentId: string,
    childTypeCode: string
  ): Promise<number> {
    return this.store.hierarchyLinks.filter((l) => {
      if (l.tenant_id !== tenantId || l.parent_id !== parentId) return false;
      const child = this.store.vocabs.get(l.child_id);
      return child?.vocabulary_type_code === childTypeCode;
    }).length;
  }

  async hasHierarchyLink(tenantId: string, parentId: string, childId: string): Promise<boolean> {
    return this.store.hierarchyLinks.some(
      (l) => l.tenant_id === tenantId && l.parent_id === parentId && l.child_id === childId
    );
  }

  async findAllFamiliesByTenant(tenantId: string) {
    return this.store.families.filter((f) => f.tenant_id === tenantId);
  }
  async findFamilyById(tenantId: string, id: string) {
    return this.store.families.find((f) => f.tenant_id === tenantId && f.id === id) ?? null;
  }
  async findFamilyByCode() {
    return null;
  }
  async countActiveChildrenOfFamily() {
    return { activeSubFamilies: 0, activeItems: 0 };
  }
  async createFamily(_tenantId: string, _input: CreateFamilyRepoInput): Promise<ArticleFamilyRecord> {
    throw new Error("not used");
  }
  async updateFamily(_tenantId: string, _id: string, _input: UpdateFamilyRepoInput) {
    return null;
  }
  async updateFamilyStatus() {
    return null;
  }
  async findAllSubFamiliesByTenant(tenantId: string) {
    return this.store.subFamilies.filter((s) => s.tenant_id === tenantId);
  }
  async findSubFamilyById(tenantId: string, id: string) {
    return this.store.subFamilies.find((s) => s.tenant_id === tenantId && s.id === id) ?? null;
  }
  async findSubFamilyByCode() {
    return null;
  }
  async countChildrenOfSubFamily() {
    return { subFamilies: 0, items: 0 };
  }
  async createSubFamily(_tenantId: string, _input: CreateSubFamilyRepoInput): Promise<ArticleSubFamilyRecord> {
    throw new Error("not used");
  }
  async updateSubFamily(_tenantId: string, _id: string, _input: UpdateSubFamilyRepoInput) {
    return null;
  }
  async updateSubFamilyStatus() {
    return null;
  }
  async findAllItemsByTenant(tenantId: string) {
    return this.store.items.filter((i) => i.tenant_id === tenantId);
  }
  async findItemById(tenantId: string, id: string) {
    return this.store.items.find((i) => i.tenant_id === tenantId && i.id === id) ?? null;
  }
  async findItemByCode(tenantId: string, code: string, excludeId?: string) {
    return (
      this.store.items.find(
        (i) => i.tenant_id === tenantId && i.code === code && i.id !== excludeId
      ) ?? null
    );
  }
  async findItemsByIds(tenantId: string, ids: string[]) {
    return this.store.items.filter((i) => i.tenant_id === tenantId && ids.includes(i.id));
  }
  async createItem(tenantId: string, input: CreateItemRepoInput): Promise<ArticleServiceRecord> {
    const id = crypto.randomUUID();
    const now = new Date();
    const chars: ArticleCharacteristicRecord[] = (input.caracteristiques ?? []).map((c) => ({
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      article_id: id,
      type_caracteristique_id: c.type_caracteristique_id,
      type_caracteristique: this.store.getVocabSummary(c.type_caracteristique_id),
      valeur_texte: c.valeur_texte,
      valeur_vocabulaire_id: c.valeur_vocabulaire_id,
      valeur_vocabulaire: c.valeur_vocabulaire_id
        ? this.store.getVocabSummary(c.valeur_vocabulaire_id)
        : null
    }));
    const item: ArticleServiceRecord = {
      id,
      tenant_id: tenantId,
      code: input.code,
      type_article_id: input.type_article_id,
      type_article: this.store.getVocabSummary(input.type_article_id),
      marque_id: input.marque_id ?? null,
      marque: input.marque_id ? this.store.getVocabSummary(input.marque_id) : null,
      modele_id: input.modele_id ?? null,
      modele: input.modele_id ? this.store.getVocabSummary(input.modele_id) : null,
      designation_fr: input.designation_fr,
      designation_ar: input.designation_ar,
      famille_id: input.famille_id,
      sous_famille_id: input.sous_famille_id,
      unite_id: input.unite_id,
      unite: this.store.getVocabSummary(input.unite_id),
      type_entite_indexation_id: input.type_entite_indexation_id,
      type_entite_indexation: null,
      soumis_fodec: input.soumis_fodec,
      prix_verrouille_facture: input.prix_verrouille_facture,
      elements_lies_ids: input.elements_lies_ids,
      caracteristiques: chars,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.store.items.push(item);
    return item;
  }
  async updateItem(
    tenantId: string,
    id: string,
    input: UpdateItemRepoInput
  ): Promise<ArticleServiceRecord | null> {
    const item = this.store.items.find((i) => i.tenant_id === tenantId && i.id === id);
    if (!item) return null;
    if (input.marque_id !== undefined) {
      item.marque_id = input.marque_id;
      item.marque = input.marque_id ? this.store.getVocabSummary(input.marque_id) : null;
    }
    if (input.modele_id !== undefined) {
      item.modele_id = input.modele_id;
      item.modele = input.modele_id ? this.store.getVocabSummary(input.modele_id) : null;
    }
    if (input.caracteristiques !== undefined) {
      item.caracteristiques = input.caracteristiques.map((c) => ({
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        article_id: id,
        type_caracteristique_id: c.type_caracteristique_id,
        type_caracteristique: this.store.getVocabSummary(c.type_caracteristique_id),
        valeur_texte: c.valeur_texte,
        valeur_vocabulaire_id: c.valeur_vocabulaire_id,
        valeur_vocabulaire: c.valeur_vocabulaire_id
          ? this.store.getVocabSummary(c.valeur_vocabulaire_id)
          : null
      }));
    }
    item.version_lock += 1;
    return item;
  }
  async updateItemStatus() {
    return null;
  }
}

function makeHeaders(tenantId = TENANT_A, userId = USER_A) {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

describe("Characteristic Profiles & Article Hierarchy / Characteristics", () => {
  it("enforces NULLS NOT DISTINCT uniqueness and line integrity validations", async () => {
    const store = new SharedInMemoryStore();
    const publisher = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      characteristicProfilesRepository: new InMemoryCharacteristicProfilesRepo(store),
      catalogRepository: new InMemoryCatalogRepoForChars(store),
      eventPublisher: publisher
    });

    // Create Level 1 profile (EQUIPEMENT_GPS, null, null)
    const createRes = await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: null,
        modele_id: null,
        heriter_parent: true,
        lignes: [
          {
            type_caracteristique_id: VOC_CHAR_FREQ_A,
            saisie_libre: true,
            type_vocabulaire_id: null,
            obligatoire: true,
            ordre_affichage: 10,
            unite_affichage: "MHz"
          }
        ]
      }
    });
    expect(createRes.statusCode).toBe(201);
    expect(
      publisher.events.some(
        (e) =>
          e.event_type === "commercial.referential.created" &&
          e.payload.entity_type === "CHARACTERISTIC_PROFILE"
      )
    ).toBe(true);

    // Duplicate (EQUIPEMENT_GPS, null, null) -> 409 ERR-CHAR-PROF-DUPLICATE
    const dupRes = await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: null,
        modele_id: null,
        lignes: []
      }
    });
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.json().code).toBe("ERR-CHAR-PROF-DUPLICATE");

    // MODELE without MARQUE -> 400 ERR-CHAR-PROF-MODEL-REQUIRES-BRAND
    const noBrandRes = await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: null,
        modele_id: VOC_FMB920_A,
        lignes: []
      }
    });
    expect(noBrandRes.statusCode).toBe(400);
    expect(noBrandRes.json().code).toBe("ERR-CHAR-PROF-MODEL-REQUIRES-BRAND");

    // saisie_libre = false without type_vocabulaire_id -> 400 ERR-CHAR-PROF-VOCAB-TYPE-REQUIRED
    const missingVocabTypeRes = await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: VOC_TELTONIKA_A,
        modele_id: null,
        lignes: [
          {
            type_caracteristique_id: VOC_CHAR_COULEUR_A,
            saisie_libre: false,
            type_vocabulaire_id: null
          }
        ]
      }
    });
    expect(missingVocabTypeRes.statusCode).toBe(400);
    expect(missingVocabTypeRes.json().code).toBe("ERR-CHAR-PROF-VOCAB-TYPE-REQUIRED");

    // saisie_libre = true with type_vocabulaire_id -> 400 ERR-CHAR-PROF-VOCAB-TYPE-FORBIDDEN
    const forbiddenVocabTypeRes = await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: VOC_TELTONIKA_A,
        modele_id: null,
        lignes: [
          {
            type_caracteristique_id: VOC_CHAR_FREQ_A,
            saisie_libre: true,
            type_vocabulaire_id: VT_COULEURS_A
          }
        ]
      }
    });
    expect(forbiddenVocabTypeRes.statusCode).toBe(400);
    expect(forbiddenVocabTypeRes.json().code).toBe("ERR-CHAR-PROF-VOCAB-TYPE-FORBIDDEN");

    await app.close();
  });

  it("resolves profiles deterministically: base, fallback, merge with override, and full replace", async () => {
    const store = new SharedInMemoryStore();
    const app = buildApp({
      characteristicProfilesRepository: new InMemoryCharacteristicProfilesRepo(store),
      catalogRepository: new InMemoryCatalogRepoForChars(store),
      eventPublisher: new InMemoryCommercialEventPublisher()
    });

    // Level 1: (EQUIPEMENT_GPS, null, null)
    await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: null,
        modele_id: null,
        heriter_parent: true,
        lignes: [
          {
            type_caracteristique_id: VOC_CHAR_FREQ_A,
            saisie_libre: true,
            obligatoire: true,
            ordre_affichage: 10,
            unite_affichage: "MHz"
          },
          {
            type_caracteristique_id: VOC_CHAR_COULEUR_A,
            saisie_libre: false,
            type_vocabulaire_id: VT_COULEURS_A,
            obligatoire: false,
            ordre_affichage: 20
          }
        ]
      }
    });

    // Level 1 only
    const resL1 = await app.inject({
      method: "GET",
      url: `/api/referentials/characteristic-profiles/resolve?typeArticleId=${VOC_GPS_A}`,
      headers: makeHeaders()
    });
    expect(resL1.statusCode).toBe(200);
    expect(resL1.json().lignes).toHaveLength(2);
    expect(resL1.json().lignes[0].type_caracteristique.code).toBe("FREQUENCE");

    // Fallback to Level 1 when MARQUE has no profile
    const resFallback = await app.inject({
      method: "GET",
      url: `/api/referentials/characteristic-profiles/resolve?typeArticleId=${VOC_GPS_A}&marqueId=${VOC_TELTONIKA_A}`,
      headers: makeHeaders()
    });
    expect(resFallback.statusCode).toBe(200);
    expect(resFallback.json().lignes).toHaveLength(2);
    expect(resFallback.json().lignes[0].source_level).toBe("TYPE_ARTICLE");

    // Level 2: (EQUIPEMENT_GPS, TELTONIKA, null) heriter_parent = true, overrides COULEUR + adds NORME_IP
    await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: VOC_TELTONIKA_A,
        modele_id: null,
        heriter_parent: true,
        lignes: [
          {
            type_caracteristique_id: VOC_CHAR_COULEUR_A,
            saisie_libre: false,
            type_vocabulaire_id: VT_COULEURS_A,
            obligatoire: true,
            ordre_affichage: 5
          },
          {
            type_caracteristique_id: VOC_CHAR_IP_A,
            saisie_libre: true,
            obligatoire: true,
            ordre_affichage: 30
          }
        ]
      }
    });

    // Resolve Level 2 (merged & sorted)
    const resL2 = await app.inject({
      method: "GET",
      url: `/api/referentials/characteristic-profiles/resolve?typeArticleId=${VOC_GPS_A}&marqueId=${VOC_TELTONIKA_A}`,
      headers: makeHeaders()
    });
    expect(resL2.statusCode).toBe(200);
    const l2Lines = resL2.json().lignes;
    expect(l2Lines).toHaveLength(3);
    expect(l2Lines[0].type_caracteristique.code).toBe("COULEUR");
    expect(l2Lines[0].ordre_affichage).toBe(5);
    expect(l2Lines[0].obligatoire).toBe(true);
    expect(l2Lines[0].source_level).toBe("MARQUE");
    expect(l2Lines[0].vocabulary_options).toHaveLength(2);
    expect(l2Lines[1].type_caracteristique.code).toBe("FREQUENCE");
    expect(l2Lines[1].source_level).toBe("TYPE_ARTICLE");
    expect(l2Lines[2].type_caracteristique.code).toBe("NORME_IP");
    expect(l2Lines[2].source_level).toBe("MARQUE");

    // Fallback to Level 2 when MODELE has no profile
    const resL3Fallback = await app.inject({
      method: "GET",
      url: `/api/referentials/characteristic-profiles/resolve?typeArticleId=${VOC_GPS_A}&marqueId=${VOC_TELTONIKA_A}&modeleId=${VOC_FMB920_A}`,
      headers: makeHeaders()
    });
    expect(resL3Fallback.statusCode).toBe(200);
    expect(resL3Fallback.json().lignes).toHaveLength(3);

    // Level 3: heriter_parent = false -> replaces completely
    await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: VOC_TELTONIKA_A,
        modele_id: VOC_FMB920_A,
        heriter_parent: false,
        lignes: [
          {
            type_caracteristique_id: VOC_CHAR_IP_A,
            saisie_libre: true,
            obligatoire: false,
            ordre_affichage: 1
          }
        ]
      }
    });

    const resL3Replace = await app.inject({
      method: "GET",
      url: `/api/referentials/characteristic-profiles/resolve?typeArticleId=${VOC_GPS_A}&marqueId=${VOC_TELTONIKA_A}&modeleId=${VOC_FMB920_A}`,
      headers: makeHeaders()
    });
    expect(resL3Replace.statusCode).toBe(200);
    expect(resL3Replace.json().lignes).toHaveLength(1);
    expect(resL3Replace.json().lignes[0].type_caracteristique.code).toBe("NORME_IP");
    expect(resL3Replace.json().lignes[0].source_level).toBe("MODELE");

    await app.close();
  });

  it("validates article hierarchy, required characteristics, vocab types, and strict tenant isolation", async () => {
    const store = new SharedInMemoryStore();
    const app = buildApp({
      characteristicProfilesRepository: new InMemoryCharacteristicProfilesRepo(store),
      catalogRepository: new InMemoryCatalogRepoForChars(store),
      eventPublisher: new InMemoryCommercialEventPublisher()
    });

    // Setup profile requiring FREQUENCE (free) and COULEUR (COULEURS_STD)
    const profRes = await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: VOC_TELTONIKA_A,
        modele_id: null,
        heriter_parent: true,
        lignes: [
          {
            type_caracteristique_id: VOC_CHAR_FREQ_A,
            saisie_libre: true,
            obligatoire: true,
            ordre_affichage: 10
          },
          {
            type_caracteristique_id: VOC_CHAR_COULEUR_A,
            saisie_libre: false,
            type_vocabulaire_id: VT_COULEURS_A,
            obligatoire: true,
            ordre_affichage: 20
          }
        ]
      }
    });
    expect(profRes.statusCode).toBe(201);
    const profId = profRes.json().id as string;

    const baseArticlePayload = {
      code: "GPS-001",
      type_article_id: VOC_GPS_A,
      designation_fr: "Boîtier GPS Teltonika",
      famille_id: FAM_A,
      sous_famille_id: SFAM_A,
      unite_id: VOC_UNITE_A
    };

    // Hierarchy mismatch: QUECLINK is not linked to EQUIPEMENT_GPS
    const badBrandRes = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: makeHeaders(),
      payload: { ...baseArticlePayload, marque_id: VOC_QUECLINK_A }
    });
    expect(badBrandRes.statusCode).toBe(400);
    expect(badBrandRes.json().code).toBe("ERR-ART-BRAND-HIERARCHY-MISMATCH");

    // Model without brand -> ERR-ART-MODEL-REQUIRES-BRAND
    const noBrandModelRes = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: makeHeaders(),
      payload: { ...baseArticlePayload, marque_id: null, modele_id: VOC_FMB920_A }
    });
    expect(noBrandModelRes.statusCode).toBe(400);
    expect(noBrandModelRes.json().code).toBe("ERR-ART-MODEL-REQUIRES-BRAND");

    // Model hierarchy mismatch: GV300 belongs to QUECLINK, not TELTONIKA
    const badModelRes = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: makeHeaders(),
      payload: { ...baseArticlePayload, marque_id: VOC_TELTONIKA_A, modele_id: VOC_GV300_A }
    });
    expect(badModelRes.statusCode).toBe(400);
    expect(badModelRes.json().code).toBe("ERR-ART-MODEL-HIERARCHY-MISMATCH");

    // Missing required characteristic -> ERR-ART-CHAR-REQUIRED
    const missingCharRes = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: makeHeaders(),
      payload: {
        ...baseArticlePayload,
        marque_id: VOC_TELTONIKA_A,
        caracteristiques: []
      }
    });
    expect(missingCharRes.statusCode).toBe(400);
    expect(missingCharRes.json().code).toBe("ERR-ART-CHAR-REQUIRED");

    // Wrong vocabulary type on COULEUR (passing TELTONIKA which is MARQUE) -> ERR-ART-CHAR-INVALID-VOCAB
    const badVocabRes = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: makeHeaders(),
      payload: {
        ...baseArticlePayload,
        marque_id: VOC_TELTONIKA_A,
        caracteristiques: [
          { type_caracteristique_id: VOC_CHAR_FREQ_A, valeur_texte: "900" },
          { type_caracteristique_id: VOC_CHAR_COULEUR_A, valeur_vocabulaire_id: VOC_TELTONIKA_A }
        ]
      }
    });
    expect(badVocabRes.statusCode).toBe(400);
    expect(badVocabRes.json().code).toBe("ERR-ART-CHAR-INVALID-VOCAB");

    // Cross-tenant vocabulary value -> 404
    const crossTenantVocabRes = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: makeHeaders(),
      payload: {
        ...baseArticlePayload,
        marque_id: VOC_TELTONIKA_A,
        caracteristiques: [
          { type_caracteristique_id: VOC_CHAR_FREQ_A, valeur_texte: "900" },
          { type_caracteristique_id: VOC_CHAR_COULEUR_A, valeur_vocabulaire_id: VOC_NOIR_B }
        ]
      }
    });
    expect(crossTenantVocabRes.statusCode).toBe(404);

    // Valid creation + mutual nullification
    const okRes = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: makeHeaders(),
      payload: {
        ...baseArticlePayload,
        marque_id: VOC_TELTONIKA_A,
        modele_id: VOC_FMB920_A,
        caracteristiques: [
          {
            type_caracteristique_id: VOC_CHAR_FREQ_A,
            valeur_texte: "900",
            valeur_vocabulaire_id: VOC_NOIR_A
          },
          {
            type_caracteristique_id: VOC_CHAR_COULEUR_A,
            valeur_texte: "should-be-nulled",
            valeur_vocabulaire_id: VOC_NOIR_A
          }
        ]
      }
    });
    expect(okRes.statusCode).toBe(201);
    const created = okRes.json();
    expect(created.marque_id).toBe(VOC_TELTONIKA_A);
    expect(created.modele_id).toBe(VOC_FMB920_A);
    expect(created.caracteristiques).toHaveLength(2);
    const freqSaved = created.caracteristiques.find(
      (c: { type_caracteristique_id: string }) => c.type_caracteristique_id === VOC_CHAR_FREQ_A
    );
    const colSaved = created.caracteristiques.find(
      (c: { type_caracteristique_id: string }) => c.type_caracteristique_id === VOC_CHAR_COULEUR_A
    );
    expect(freqSaved.valeur_texte).toBe("900");
    expect(freqSaved.valeur_vocabulaire_id).toBeNull();
    expect(colSaved.valeur_vocabulaire_id).toBe(VOC_NOIR_A);
    expect(colSaved.valeur_texte).toBeNull();

    // Strict tenant isolation: Tenant B cannot list, get, or resolve Tenant A's profiles
    const listB = await app.inject({
      method: "GET",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(TENANT_B, USER_B)
    });
    expect(listB.statusCode).toBe(200);
    expect(listB.json().data).toHaveLength(0);

    const getB = await app.inject({
      method: "GET",
      url: `/api/referentials/characteristic-profiles/${profId}`,
      headers: makeHeaders(TENANT_B, USER_B)
    });
    expect(getB.statusCode).toBe(404);

    const resolveB = await app.inject({
      method: "GET",
      url: `/api/referentials/characteristic-profiles/resolve?typeArticleId=${VOC_GPS_A}`,
      headers: makeHeaders(TENANT_B, USER_B)
    });
    expect(resolveB.statusCode).toBe(404);

    await app.close();
  });

  it("persists marque, modele, and characteristics across full POST -> GET -> PATCH (model change & clear) -> GET cycle", async () => {
    const store = new SharedInMemoryStore();
    const app = buildApp({
      characteristicProfilesRepository: new InMemoryCharacteristicProfilesRepo(store),
      catalogRepository: new InMemoryCatalogRepoForChars(store),
      eventPublisher: new InMemoryCommercialEventPublisher()
    });

    // Setup active profile for (EQUIPEMENT_GPS, TELTONIKA, null)
    const profRes = await app.inject({
      method: "POST",
      url: "/api/referentials/characteristic-profiles",
      headers: makeHeaders(),
      payload: {
        type_article_id: VOC_GPS_A,
        marque_id: VOC_TELTONIKA_A,
        modele_id: null,
        heriter_parent: true,
        lignes: [
          {
            type_caracteristique_id: VOC_CHAR_FREQ_A,
            saisie_libre: true,
            obligatoire: true,
            ordre_affichage: 10,
            unite_affichage: "MHz"
          },
          {
            type_caracteristique_id: VOC_CHAR_COULEUR_A,
            saisie_libre: false,
            type_vocabulaire_id: VT_COULEURS_A,
            obligatoire: true,
            ordre_affichage: 20
          }
        ]
      }
    });
    expect(profRes.statusCode).toBe(201);

    // 1. POST Article with marque + modele + characteristics
    const postRes = await app.inject({
      method: "POST",
      url: "/api/referentials/catalog/items",
      headers: makeHeaders(),
      payload: {
        code: "GPS-CYCLE-01",
        type_article_id: VOC_GPS_A,
        marque_id: VOC_TELTONIKA_A,
        modele_id: VOC_FMB920_A,
        designation_fr: "Traceur GPS Cycle",
        famille_id: FAM_A,
        sous_famille_id: SFAM_A,
        unite_id: VOC_UNITE_A,
        caracteristiques: [
          { type_caracteristique_id: VOC_CHAR_FREQ_A, valeur_texte: "900" },
          { type_caracteristique_id: VOC_CHAR_COULEUR_A, valeur_vocabulaire_id: VOC_NOIR_A }
        ]
      }
    });
    expect(postRes.statusCode).toBe(201);
    const createdId = postRes.json().id as string;

    // 2. GET Article by id & via catalog tree -> marque, modele, caracteristiques preserved
    const get1Res = await app.inject({
      method: "GET",
      url: `/api/referentials/catalog/items/${createdId}`,
      headers: makeHeaders()
    });
    expect(get1Res.statusCode).toBe(200);
    const fetched1 = get1Res.json();
    expect(fetched1.marque_id).toBe(VOC_TELTONIKA_A);
    expect(fetched1.marque?.code).toBe("TELTONIKA");
    expect(fetched1.modele_id).toBe(VOC_FMB920_A);
    expect(fetched1.modele?.code).toBe("FMB920");
    expect(fetched1.caracteristiques).toHaveLength(2);

    const treeRes = await app.inject({
      method: "GET",
      url: "/api/referentials/catalog/tree",
      headers: makeHeaders()
    });
    expect(treeRes.statusCode).toBe(200);
    const treeItem = treeRes.json().data[0].sub_families[0].items.find(
      (i: { id: string }) => i.id === createdId
    );
    expect(treeItem.marque_id).toBe(VOC_TELTONIKA_A);
    expect(treeItem.modele_id).toBe(VOC_FMB920_A);
    expect(treeItem.caracteristiques).toHaveLength(2);

    // 3. PATCH Article: change modele_id from FMB920 -> FMB120 & update characteristic
    const patch1Res = await app.inject({
      method: "PATCH",
      url: `/api/referentials/catalog/items/${createdId}`,
      headers: makeHeaders(),
      payload: {
        modele_id: VOC_FMB120_A,
        caracteristiques: [
          { type_caracteristique_id: VOC_CHAR_FREQ_A, valeur_texte: "1800" },
          { type_caracteristique_id: VOC_CHAR_COULEUR_A, valeur_vocabulaire_id: VOC_BLANC_A }
        ],
        version_lock: fetched1.version_lock
      }
    });
    expect(patch1Res.statusCode).toBe(200);

    // 4. GET Article -> verify updated modele_id & characteristics
    const get2Res = await app.inject({
      method: "GET",
      url: `/api/referentials/catalog/items/${createdId}`,
      headers: makeHeaders()
    });
    expect(get2Res.statusCode).toBe(200);
    const fetched2 = get2Res.json();
    expect(fetched2.marque_id).toBe(VOC_TELTONIKA_A);
    expect(fetched2.modele_id).toBe(VOC_FMB120_A);
    expect(fetched2.modele?.code).toBe("FMB120");
    expect(
      fetched2.caracteristiques.find(
        (c: { type_caracteristique_id: string }) => c.type_caracteristique_id === VOC_CHAR_FREQ_A
      )?.valeur_texte
    ).toBe("1800");
    expect(
      fetched2.caracteristiques.find(
        (c: { type_caracteristique_id: string }) => c.type_caracteristique_id === VOC_CHAR_COULEUR_A
      )?.valeur_vocabulaire_id
    ).toBe(VOC_BLANC_A);

    // 5. PATCH Article: explicitly clear modele_id -> null
    const patch2Res = await app.inject({
      method: "PATCH",
      url: `/api/referentials/catalog/items/${createdId}`,
      headers: makeHeaders(),
      payload: {
        modele_id: null,
        version_lock: fetched2.version_lock
      }
    });
    expect(patch2Res.statusCode).toBe(200);

    const get3Res = await app.inject({
      method: "GET",
      url: `/api/referentials/catalog/items/${createdId}`,
      headers: makeHeaders()
    });
    expect(get3Res.statusCode).toBe(200);
    expect(get3Res.json().marque_id).toBe(VOC_TELTONIKA_A);
    expect(get3Res.json().modele_id).toBeNull();
    expect(get3Res.json().modele).toBeNull();

    await app.close();
  });
});
