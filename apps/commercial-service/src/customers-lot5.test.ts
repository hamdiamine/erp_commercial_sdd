import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type {
  ActiveStatus,
  CustomerStatus,
  ReasonUsageCategory,
  RiskLevel
} from "./generated/prisma/index.js";
import type {
  CreateCustomerCategoryRepoInput,
  CustomerCategoriesRepository,
  CustomerCategoryRecord,
  ListCustomerCategoriesFilter,
  ScenarioRelanceSummary,
  UpdateCustomerCategoryRepoInput
} from "./modules/customer-categories/customer-categories.repository.js";
import type {
  CreateCustomerRepoInput,
  CustomerCategorySummary,
  CustomerPaymentTermSummary,
  CustomerRecord,
  CustomerSectorSummary,
  CustomersRepository,
  ListCustomersFilter,
  PaginatedCustomersResult,
  UpdateCustomerRepoInput
} from "./modules/customers/customers.repository.js";
import type {
  CreatePricingWithInitialPeriodInput,
  ListPricingFilter,
  OpenPricingPeriodRepoInput,
  OpenPricingPeriodRepoResult,
  PricingArticleSummaryRecord,
  PricingCustomerCategorySummaryRecord,
  PricingDetailRecord,
  PricingPeriodRecord,
  PricingRecord,
  PricingRepository,
  PricingSectorSummaryRecord,
  PricingVatSummaryRecord
} from "./modules/pricing/pricing.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const REASON_RECOVERY_A = "31000000-0000-4000-8000-000000000001";
const REASON_CLAIM_A = "31000000-0000-4000-8000-000000000002";
const REASON_RECOVERY_B = "31000000-0000-4000-8000-000000000003";

const SECTOR_A = "32000000-0000-4000-8000-000000000001";
const SECTOR_B = "32000000-0000-4000-8000-000000000002";

const PAYTERM_A = "33000000-0000-4000-8000-000000000001";

const ART_A = "34000000-0000-4000-8000-000000000001";
const TVA_19_A = "35000000-0000-4000-8000-000000000001";

class InMemoryCustomerCategoriesRepository implements CustomerCategoriesRepository {
  readonly items = new Map<string, CustomerCategoryRecord>();
  readonly reasons = new Map<string, { tenantId: string; rec: ScenarioRelanceSummary }>();

  seedFixtures(): void {
    this.reasons.set(REASON_RECOVERY_A, {
      tenantId: TENANT_A,
      rec: {
        id: REASON_RECOVERY_A,
        code: "AREC-REL1",
        libelle_fr: "Relance 1",
        libelle_ar: null,
        categorie_usage: "ACTION_RECOUVREMENT" as ReasonUsageCategory,
        statut: "ACTIF"
      }
    });
    this.reasons.set(REASON_CLAIM_A, {
      tenantId: TENANT_A,
      rec: {
        id: REASON_CLAIM_A,
        code: "MRCL-01",
        libelle_fr: "Réclamation",
        libelle_ar: null,
        categorie_usage: "MOTIF_RECLAMATION" as ReasonUsageCategory,
        statut: "ACTIF"
      }
    });
    this.reasons.set(REASON_RECOVERY_B, {
      tenantId: TENANT_B,
      rec: {
        id: REASON_RECOVERY_B,
        code: "AREC-B",
        libelle_fr: "Relance B",
        libelle_ar: null,
        categorie_usage: "ACTION_RECOUVREMENT" as ReasonUsageCategory,
        statut: "ACTIF"
      }
    });
  }

  async findManyByTenant(
    tenantId: string,
    filter: ListCustomerCategoriesFilter
  ): Promise<CustomerCategoryRecord[]> {
    const q = filter.search?.trim().toLowerCase();
    return Array.from(this.items.values())
      .filter((item) => {
        if (item.tenant_id !== tenantId) return false;
        if (filter.niveau_risque && item.niveau_risque !== filter.niveau_risque) return false;
        if (filter.statut && item.statut !== filter.statut) return false;
        if (q) {
          const hay = `${item.code} ${item.libelle_fr} ${item.libelle_ar ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<CustomerCategoryRecord | null> {
    const item = this.items.get(id);
    if (!item || item.tenant_id !== tenantId) return null;
    return item;
  }

  async findByCodeAndTenant(
    tenantId: string,
    normalizedCode: string
  ): Promise<{ id: string } | null> {
    for (const item of this.items.values()) {
      if (item.tenant_id === tenantId && item.code === normalizedCode) {
        return { id: item.id };
      }
    }
    return null;
  }

  async findReasonActionByIdAndTenant(
    tenantId: string,
    reasonActionId: string
  ): Promise<ScenarioRelanceSummary | null> {
    const entry = this.reasons.get(reasonActionId);
    if (!entry || entry.tenantId !== tenantId) return null;
    return entry.rec;
  }

  async create(
    tenantId: string,
    input: CreateCustomerCategoryRepoInput
  ): Promise<CustomerCategoryRecord> {
    const now = new Date();
    const scenario = input.scenario_relance_id
      ? (this.reasons.get(input.scenario_relance_id)?.rec ?? null)
      : null;
    const record: CustomerCategoryRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      code: input.code,
      libelle_fr: input.libelle_fr,
      libelle_ar: input.libelle_ar,
      niveau_risque: input.niveau_risque,
      encours_defaut_tnd: input.encours_defaut_tnd,
      remise_max_pct: input.remise_max_pct,
      delai_alerte_contentieux_j: input.delai_alerte_contentieux_j,
      blocage_auto_impaye: input.blocage_auto_impaye,
      scenario_relance_id: input.scenario_relance_id,
      scenario_relance: scenario,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.items.set(record.id, record);
    return record;
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateCustomerCategoryRepoInput
  ): Promise<CustomerCategoryRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (
      input.expected_version_lock !== undefined &&
      existing.version_lock !== input.expected_version_lock
    ) {
      return null;
    }
    const nextScenarioId =
      input.scenario_relance_id !== undefined
        ? input.scenario_relance_id
        : existing.scenario_relance_id;
    const updated: CustomerCategoryRecord = {
      ...existing,
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
      ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
      ...(input.niveau_risque !== undefined ? { niveau_risque: input.niveau_risque } : {}),
      ...(input.encours_defaut_tnd !== undefined
        ? { encours_defaut_tnd: input.encours_defaut_tnd }
        : {}),
      ...(input.remise_max_pct !== undefined ? { remise_max_pct: input.remise_max_pct } : {}),
      ...(input.delai_alerte_contentieux_j !== undefined
        ? { delai_alerte_contentieux_j: input.delai_alerte_contentieux_j }
        : {}),
      ...(input.blocage_auto_impaye !== undefined
        ? { blocage_auto_impaye: input.blocage_auto_impaye }
        : {}),
      scenario_relance_id: nextScenarioId,
      scenario_relance: nextScenarioId ? (this.reasons.get(nextScenarioId)?.rec ?? null) : null,
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.items.set(id, updated);
    return updated;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<CustomerCategoryRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (expectedVersionLock !== undefined && existing.version_lock !== expectedVersionLock) {
      return null;
    }
    const updated: CustomerCategoryRecord = {
      ...existing,
      statut,
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.items.set(id, updated);
    return updated;
  }
}

class InMemoryCustomersRepository implements CustomersRepository {
  readonly items = new Map<string, CustomerRecord>();
  readonly sectors = new Map<string, { tenantId: string; rec: CustomerSectorSummary }>();
  readonly paymentTerms = new Map<string, { tenantId: string; rec: CustomerPaymentTermSummary }>();

  constructor(private readonly categoriesRepo: InMemoryCustomerCategoriesRepository) {
    this.sectors.set(SECTOR_A, {
      tenantId: TENANT_A,
      rec: { id: SECTOR_A, code: "DR-TUN", libelle_fr: "DR Tunis", libelle_ar: null, statut: "ACTIF" }
    });
    this.sectors.set(SECTOR_B, {
      tenantId: TENANT_B,
      rec: { id: SECTOR_B, code: "DR-SFAX", libelle_fr: "DR Sfax", libelle_ar: null, statut: "ACTIF" }
    });
    this.paymentTerms.set(PAYTERM_A, {
      tenantId: TENANT_A,
      rec: { id: PAYTERM_A, code: "MOD-VIR45", libelle_fr: "Virement 45j", libelle_ar: null, statut: "ACTIF" }
    });
  }

  setStatusDirectly(id: string, statut: CustomerStatus): void {
    const rec = this.items.get(id);
    if (rec) {
      this.items.set(id, { ...rec, statut });
    }
  }

  async findManyByTenant(
    tenantId: string,
    filter: ListCustomersFilter
  ): Promise<PaginatedCustomersResult> {
    const q = filter.search?.trim().toLowerCase();
    const filtered = Array.from(this.items.values())
      .filter((item) => {
        if (item.tenant_id !== tenantId) return false;
        if (filter.categorie_client_id && item.categorie_client_id !== filter.categorie_client_id) {
          return false;
        }
        if (filter.secteur_zone_id && item.secteur_zone_id !== filter.secteur_zone_id) {
          return false;
        }
        if (filter.niveau_risque && item.niveau_risque !== filter.niveau_risque) return false;
        if (filter.statut && item.statut !== filter.statut) return false;
        if (q) {
          const hay =
            `${item.code_client} ${item.raison_sociale} ${item.matricule_fiscal} ${item.email_facturation}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.code_client.localeCompare(b.code_client));

    const start = (filter.page - 1) * filter.limit;
    return {
      items: filtered.slice(start, start + filter.limit),
      total: filtered.length
    };
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<CustomerRecord | null> {
    const rec = this.items.get(id);
    if (!rec || rec.tenant_id !== tenantId) return null;
    return rec;
  }

  async findByCodeAndTenant(
    tenantId: string,
    normalizedCode: string
  ): Promise<{ id: string } | null> {
    for (const rec of this.items.values()) {
      if (rec.tenant_id === tenantId && rec.code_client === normalizedCode) {
        return { id: rec.id };
      }
    }
    return null;
  }

  async findActiveByMatriculeFiscalAndTenant(
    tenantId: string,
    normalizedMf: string,
    excludeId?: string
  ): Promise<{ id: string } | null> {
    for (const rec of this.items.values()) {
      if (
        rec.tenant_id === tenantId &&
        rec.matricule_fiscal === normalizedMf &&
        rec.statut !== "INACTIF" &&
        rec.id !== excludeId
      ) {
        return { id: rec.id };
      }
    }
    return null;
  }

  async findNextAutoCodeClient(tenantId: string): Promise<string> {
    let maxNum = 0;
    for (const rec of this.items.values()) {
      if (rec.tenant_id !== tenantId) continue;
      const m = /^CL-(\d+)$/.exec(rec.code_client);
      if (m?.[1]) {
        const n = Number.parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `CL-${String(maxNum + 1).padStart(5, "0")}`;
  }

  async findCategoryByIdAndTenant(
    tenantId: string,
    categoryId: string
  ): Promise<CustomerCategorySummary | null> {
    const cat = await this.categoriesRepo.findByIdAndTenant(tenantId, categoryId);
    if (!cat) return null;
    return {
      id: cat.id,
      code: cat.code,
      libelle_fr: cat.libelle_fr,
      libelle_ar: cat.libelle_ar,
      niveau_risque: cat.niveau_risque,
      encours_defaut_tnd: cat.encours_defaut_tnd,
      statut: cat.statut
    };
  }

  async findSectorByIdAndTenant(
    tenantId: string,
    sectorId: string
  ): Promise<CustomerSectorSummary | null> {
    const entry = this.sectors.get(sectorId);
    if (!entry || entry.tenantId !== tenantId) return null;
    return entry.rec;
  }

  async findPaymentTermByIdAndTenant(
    tenantId: string,
    paymentTermId: string
  ): Promise<CustomerPaymentTermSummary | null> {
    const entry = this.paymentTerms.get(paymentTermId);
    if (!entry || entry.tenantId !== tenantId) return null;
    return entry.rec;
  }

  async create(tenantId: string, input: CreateCustomerRepoInput): Promise<CustomerRecord> {
    const now = new Date();
    const cat = (await this.findCategoryByIdAndTenant(tenantId, input.categorie_client_id))!;
    const sec = (await this.findSectorByIdAndTenant(tenantId, input.secteur_zone_id))!;
    const pt = input.modalite_paiement_id
      ? await this.findPaymentTermByIdAndTenant(tenantId, input.modalite_paiement_id)
      : null;

    const rec: CustomerRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      code_client: input.code_client,
      raison_sociale: input.raison_sociale,
      type_client: input.type_client,
      matricule_fiscal: input.matricule_fiscal,
      registre_rne: input.registre_rne,
      email_facturation: input.email_facturation,
      telephone: input.telephone,
      adresse: input.adresse,
      categorie_client_id: input.categorie_client_id,
      categorie_client: cat,
      niveau_risque: input.niveau_risque,
      secteur_zone_id: input.secteur_zone_id,
      secteur_zone: sec,
      commercial_user_id: input.commercial_user_id,
      modalite_paiement_id: input.modalite_paiement_id,
      modalite_paiement: pt,
      encours_autorise_tnd: input.encours_autorise_tnd,
      encours_consomme_tnd: "0.000",
      exonere_tva: input.exonere_tva,
      fodec_exempt: input.fodec_exempt,
      stamp_duty_exempt: input.stamp_duty_exempt,
      vat_suspension_cert_number: input.vat_suspension_cert_number,
      vat_suspension_po_ref: input.vat_suspension_po_ref,
      vat_suspension_valid_from: input.vat_suspension_valid_from,
      vat_suspension_valid_until: input.vat_suspension_valid_until,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.items.set(rec.id, rec);
    return rec;
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateCustomerRepoInput
  ): Promise<CustomerRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (
      input.expected_version_lock !== undefined &&
      existing.version_lock !== input.expected_version_lock
    ) {
      return null;
    }
    const updated: CustomerRecord = {
      ...existing,
      ...(input.raison_sociale !== undefined ? { raison_sociale: input.raison_sociale } : {}),
      ...(input.type_client !== undefined ? { type_client: input.type_client } : {}),
      ...(input.matricule_fiscal !== undefined ? { matricule_fiscal: input.matricule_fiscal } : {}),
      ...(input.registre_rne !== undefined ? { registre_rne: input.registre_rne } : {}),
      ...(input.email_facturation !== undefined
        ? { email_facturation: input.email_facturation }
        : {}),
      ...(input.telephone !== undefined ? { telephone: input.telephone } : {}),
      ...(input.adresse !== undefined ? { adresse: input.adresse } : {}),
      ...(input.niveau_risque !== undefined ? { niveau_risque: input.niveau_risque } : {}),
      ...(input.encours_autorise_tnd !== undefined
        ? { encours_autorise_tnd: input.encours_autorise_tnd }
        : {}),
      ...(input.exonere_tva !== undefined ? { exonere_tva: input.exonere_tva } : {}),
      ...(input.fodec_exempt !== undefined ? { fodec_exempt: input.fodec_exempt } : {}),
      ...(input.stamp_duty_exempt !== undefined
        ? { stamp_duty_exempt: input.stamp_duty_exempt }
        : {}),
      ...(input.vat_suspension_cert_number !== undefined
        ? { vat_suspension_cert_number: input.vat_suspension_cert_number }
        : {}),
      ...(input.vat_suspension_po_ref !== undefined
        ? { vat_suspension_po_ref: input.vat_suspension_po_ref }
        : {}),
      ...(input.vat_suspension_valid_from !== undefined
        ? { vat_suspension_valid_from: input.vat_suspension_valid_from }
        : {}),
      ...(input.vat_suspension_valid_until !== undefined
        ? { vat_suspension_valid_until: input.vat_suspension_valid_until }
        : {}),
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.items.set(id, updated);
    return updated;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: CustomerStatus,
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<CustomerRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (expectedVersionLock !== undefined && existing.version_lock !== expectedVersionLock) {
      return null;
    }
    const updated: CustomerRecord = {
      ...existing,
      statut,
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.items.set(id, updated);
    return updated;
  }
}

class MinimalPricingRepoForWiring implements PricingRepository {
  private readonly pricings = new Map<string, PricingDetailRecord>();
  private readonly article: PricingArticleSummaryRecord = {
    id: ART_A,
    code: "SRV-001",
    designation_fr: "Service Global",
    designation_ar: null,
    type_entite_indexation_id: null,
    famille_id: crypto.randomUUID(),
    tva_defaut_id: TVA_19_A,
    statut: "ACTIF"
  };
  private readonly vat: PricingVatSummaryRecord = {
    id: TVA_19_A,
    tenant_id: TENANT_A,
    code: "TVA-19",
    taux: "19.00",
    libelle: "TVA 19%",
    libelle_ar: null,
    statut: "ACTIF",
    version_lock: 1
  };

  constructor(private readonly categoriesRepo: InMemoryCustomerCategoriesRepository) {}

  async findAvailableArticles(): Promise<PricingArticleSummaryRecord[]> {
    return [this.article];
  }

  async findManyByTenant(tenantId: string, filter: ListPricingFilter): Promise<PricingRecord[]> {
    return Array.from(this.pricings.values())
      .filter((p) => {
        if (p.tenant_id !== tenantId) return false;
        if (filter.categorie_client_id && p.categorie_client_id !== filter.categorie_client_id) {
          return false;
        }
        return true;
      })
      .map(({ periods: _p, ...summary }) => summary);
  }

  async findByIdWithPeriods(tenantId: string, id: string): Promise<PricingDetailRecord | null> {
    const p = this.pricings.get(id);
    if (!p || p.tenant_id !== tenantId) return null;
    return p;
  }

  async findByAxesInTenant(
    tenantId: string,
    articleId: string,
    secteurZoneId: string | null,
    categorieClientId: string | null
  ): Promise<{ id: string } | null> {
    for (const p of this.pricings.values()) {
      if (
        p.tenant_id === tenantId &&
        p.article_id === articleId &&
        p.secteur_zone_id === secteurZoneId &&
        p.categorie_client_id === categorieClientId
      ) {
        return { id: p.id };
      }
    }
    return null;
  }

  async findPeriodsByPricingId(): Promise<PricingPeriodRecord[]> {
    return [];
  }

  async findArticleByIdAndTenant(
    tenantId: string,
    articleId: string
  ): Promise<PricingArticleSummaryRecord | null> {
    return tenantId === TENANT_A && articleId === ART_A ? this.article : null;
  }

  async findSectorByIdAndTenant(): Promise<PricingSectorSummaryRecord | null> {
    return null;
  }

  async findCustomerCategoryByIdAndTenant(
    tenantId: string,
    categoryId: string
  ): Promise<PricingCustomerCategorySummaryRecord | null> {
    const cat = await this.categoriesRepo.findByIdAndTenant(tenantId, categoryId);
    if (!cat) return null;
    return {
      id: cat.id,
      code: cat.code,
      libelle_fr: cat.libelle_fr,
      libelle_ar: cat.libelle_ar,
      statut: cat.statut
    };
  }

  async findVatByIdAndTenant(
    tenantId: string,
    vatId: string
  ): Promise<PricingVatSummaryRecord | null> {
    return tenantId === TENANT_A && vatId === TVA_19_A ? this.vat : null;
  }

  async createWithInitialPeriod(
    tenantId: string,
    input: CreatePricingWithInitialPeriodInput
  ): Promise<PricingRecord> {
    const now = new Date();
    const id = crypto.randomUUID();
    const cat = input.categorie_client_id
      ? await this.findCustomerCategoryByIdAndTenant(tenantId, input.categorie_client_id)
      : null;
    const period: PricingPeriodRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      tarification_id: id,
      tva_id: input.tva_id,
      tva: this.vat,
      prix_unitaire_ht: input.prix_unitaire_ht,
      date_debut: input.date_debut,
      date_fin: null,
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    const detail: PricingDetailRecord = {
      id,
      tenant_id: tenantId,
      article_id: input.article_id,
      secteur_zone_id: input.secteur_zone_id,
      categorie_client_id: input.categorie_client_id,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now,
      article: this.article,
      secteur_zone: null,
      categorie_client: cat,
      current_period: period,
      periods: [period]
    };
    this.pricings.set(id, detail);
    const { periods: _p, ...summary } = detail;
    return summary;
  }

  async openNewPeriod(
    _tenantId: string,
    _pricingId: string,
    _input: OpenPricingPeriodRepoInput
  ): Promise<OpenPricingPeriodRepoResult> {
    throw new Error("Not needed in this test");
  }

  async updateStatus(): Promise<PricingRecord | null> {
    return null;
  }
}

describe("Lot 5 — Customer Categories, Customers & Pricing categorie_client_id wiring", () => {
  let app: FastifyInstance;
  let categoriesRepo: InMemoryCustomerCategoriesRepository;
  let customersRepo: InMemoryCustomersRepository;
  let pricingRepo: MinimalPricingRepoForWiring;
  let publisher: InMemoryCommercialEventPublisher;

  const headersA = { "x-tenant-id": TENANT_A, "x-user-id": USER_A };
  const headersB = { "x-tenant-id": TENANT_B, "x-user-id": USER_B };

  beforeEach(async () => {
    categoriesRepo = new InMemoryCustomerCategoriesRepository();
    categoriesRepo.seedFixtures();
    customersRepo = new InMemoryCustomersRepository(categoriesRepo);
    pricingRepo = new MinimalPricingRepoForWiring(categoriesRepo);
    publisher = new InMemoryCommercialEventPublisher();

    app = buildApp({
      customerCategoriesRepository: categoriesRepo,
      customersRepository: customersRepo,
      pricingRepository: pricingRepo,
      eventPublisher: publisher
    });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("enforces case-insensitive code uniqueness per tenant and validates scenario_relance_id", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/referentials/customer-categories",
      headers: headersA,
      payload: {
        code: "cat-pme",
        libelle_fr: "PME Tunisiennes",
        niveau_risque: "MOYENNEMENT_SOLVABLE",
        encours_defaut_tnd: "50000.000",
        remise_max_pct: 10,
        delai_alerte_contentieux_j: 60,
        blocage_auto_impaye: true,
        scenario_relance_id: REASON_RECOVERY_A
      }
    });
    expect(created.statusCode).toBe(201);
    const body = created.json();
    expect(body.code).toBe("CAT-PME");
    expect(body.encours_defaut_tnd).toBe("50000.000");
    expect(body.remise_max_pct).toBe("10.00");

    // Duplicate in Tenant A -> 409 ERR-CATCLI-001
    const dup = await app.inject({
      method: "POST",
      url: "/api/referentials/customer-categories",
      headers: headersA,
      payload: {
        code: "CAT-pme",
        libelle_fr: "Doublon",
        encours_defaut_tnd: "0.000"
      }
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().code).toBe("ERR-CATCLI-001");

    // Same code in Tenant B -> 201
    const tenantBCreate = await app.inject({
      method: "POST",
      url: "/api/referentials/customer-categories",
      headers: headersB,
      payload: {
        code: "CAT-PME",
        libelle_fr: "PME Tenant B",
        encours_defaut_tnd: "10000.000"
      }
    });
    expect(tenantBCreate.statusCode).toBe(201);

    // Non-recovery reason -> 400 ERR-CATCLI-INVALID-SCENARIO
    const badScenario = await app.inject({
      method: "POST",
      url: "/api/referentials/customer-categories",
      headers: headersA,
      payload: {
        code: "CAT-BAD",
        libelle_fr: "Bad Scenario",
        encours_defaut_tnd: "0.000",
        scenario_relance_id: REASON_CLAIM_A
      }
    });
    expect(badScenario.statusCode).toBe(400);
    expect(badScenario.json().code).toBe("ERR-CATCLI-INVALID-SCENARIO");

    // Cross-tenant scenario -> 404
    const crossScenario = await app.inject({
      method: "POST",
      url: "/api/referentials/customer-categories",
      headers: headersA,
      payload: {
        code: "CAT-CROSS",
        libelle_fr: "Cross Scenario",
        encours_defaut_tnd: "0.000",
        scenario_relance_id: REASON_RECOVERY_B
      }
    });
    expect(crossScenario.statusCode).toBe(404);
  });

  it("creates customers with auto code_client, category inheritance, Tunisian MF/CIN, VAT suspension, and workflow-only status protection", async () => {
    const catRes = await app.inject({
      method: "POST",
      url: "/api/referentials/customer-categories",
      headers: headersA,
      payload: {
        code: "CAT-PME",
        libelle_fr: "PME",
        niveau_risque: "MOYENNEMENT_SOLVABLE",
        encours_defaut_tnd: "50000.000",
        delai_alerte_contentieux_j: 60
      }
    });
    const catId = catRes.json().id as string;

    // 1. Create MORALE with valid MF & VAT suspension (inherits niveau_risque & encours_autorise_tnd)
    const createRes = await app.inject({
      method: "POST",
      url: "/api/referentials/customers",
      headers: headersA,
      payload: {
        raison_sociale: "Alpha Industries SARL",
        type_client: "MORALE",
        matricule_fiscal: "1234567/A/M/000",
        email_facturation: "facturation@alpha.tn",
        telephone: "+216 71 000 001",
        adresse: "Tunis",
        categorie_client_id: catId,
        secteur_zone_id: SECTOR_A,
        commercial_user_id: USER_A,
        modalite_paiement_id: PAYTERM_A,
        exonere_tva: true,
        fodec_exempt: true,
        stamp_duty_exempt: false,
        vat_suspension_cert_number: "ATT-2026-0458",
        vat_suspension_valid_from: "2026-01-01",
        vat_suspension_valid_until: "2026-12-31"
      }
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.code_client).toBe("CL-00001");
    expect(created.niveau_risque).toBe("MOYENNEMENT_SOLVABLE");
    expect(created.encours_autorise_tnd).toBe("50000.000");
    expect(created.encours_consomme_tnd).toBe("0.000");
    expect(created.fodec_exempt).toBe(true);
    expect(created.stamp_duty_exempt).toBe(false);

    // 2. Duplicate active MF -> 409 ERR-CLI-001
    const dupMf = await app.inject({
      method: "POST",
      url: "/api/referentials/customers",
      headers: headersA,
      payload: {
        raison_sociale: "Doublon MF SARL",
        type_client: "MORALE",
        matricule_fiscal: "1234567/a/m/000",
        email_facturation: "dup@alpha.tn",
        telephone: "+216 71 000 002",
        adresse: "Tunis",
        categorie_client_id: catId,
        secteur_zone_id: SECTOR_A,
        commercial_user_id: USER_A
      }
    });
    expect(dupMf.statusCode).toBe(409);
    expect(dupMf.json().code).toBe("ERR-CLI-001");

    // 3. Invalid MF format -> 400 ERR-CLI-INVALID-MF
    const badMf = await app.inject({
      method: "POST",
      url: "/api/referentials/customers",
      headers: headersA,
      payload: {
        raison_sociale: "Bad MF SARL",
        type_client: "MORALE",
        matricule_fiscal: "ABC-123",
        email_facturation: "bad@alpha.tn",
        telephone: "+216 71 000 003",
        adresse: "Tunis",
        categorie_client_id: catId,
        secteur_zone_id: SECTOR_A,
        commercial_user_id: USER_A
      }
    });
    expect(badMf.statusCode).toBe(400);
    expect(badMf.json().code).toBe("ERR-CLI-INVALID-MF");

    // 4. Invalid VAT suspension dates (from > until) -> 400 ERR-CLI-VAT-SUSPENSION
    const badVat = await app.inject({
      method: "POST",
      url: "/api/referentials/customers",
      headers: headersA,
      payload: {
        raison_sociale: "Bad VAT SARL",
        type_client: "MORALE",
        matricule_fiscal: "7654321/B/M/000",
        email_facturation: "vat@alpha.tn",
        telephone: "+216 71 000 004",
        adresse: "Tunis",
        categorie_client_id: catId,
        secteur_zone_id: SECTOR_A,
        commercial_user_id: USER_A,
        exonere_tva: true,
        vat_suspension_cert_number: "ATT-BAD",
        vat_suspension_valid_from: "2026-12-31",
        vat_suspension_valid_until: "2026-01-01"
      }
    });
    expect(badVat.statusCode).toBe(400);
    expect(badVat.json().code).toBe("ERR-CLI-VAT-SUSPENSION");

    // 5. Reject read-only encours_consomme_tnd on PATCH -> 400
    const badPatch = await app.inject({
      method: "PATCH",
      url: `/api/referentials/customers/${created.id}`,
      headers: headersA,
      payload: {
        encours_consomme_tnd: "999.000"
      }
    });
    expect(badPatch.statusCode).toBe(400);

    // 6. Workflow-only status protection -> 403 ERR-CLI-STATUS-WORKFLOW-ONLY
    const setBlocked = await app.inject({
      method: "PATCH",
      url: `/api/referentials/customers/${created.id}/status`,
      headers: headersA,
      payload: { statut: "BLOQUE_RECOUVREMENT" }
    });
    expect(setBlocked.statusCode).toBe(403);
    expect(setBlocked.json().code).toBe("ERR-CLI-STATUS-WORKFLOW-ONLY");

    customersRepo.setStatusDirectly(created.id, "BLOQUE_RECOUVREMENT");
    const unblockAttempt = await app.inject({
      method: "PATCH",
      url: `/api/referentials/customers/${created.id}/status`,
      headers: headersA,
      payload: { statut: "ACTIF" }
    });
    expect(unblockAttempt.statusCode).toBe(403);
    expect(unblockAttempt.json().code).toBe("ERR-CLI-STATUS-WORKFLOW-ONLY");

    // 7. Cross-tenant GET -> 404
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/referentials/customers/${created.id}`,
      headers: headersB
    });
    expect(crossGet.statusCode).toBe(404);

    // 8. Kafka events published
    expect(
      publisher.events.some(
        (e) =>
          e.event_type === "commercial.referential.created" &&
          e.payload.entity_type === "CUSTOMER" &&
          e.payload.code === "CL-00001"
      )
    ).toBe(true);
  });

  it("wires categorie_client_id on ref_tarification with tenant isolation", async () => {
    const catARes = await app.inject({
      method: "POST",
      url: "/api/referentials/customer-categories",
      headers: headersA,
      payload: {
        code: "CAT-GC",
        libelle_fr: "Grands Comptes",
        niveau_risque: "SOLVABLE" as RiskLevel,
        encours_defaut_tnd: "150000.000"
      }
    });
    const catAId = catARes.json().id as string;

    const catBRes = await app.inject({
      method: "POST",
      url: "/api/referentials/customer-categories",
      headers: headersB,
      payload: {
        code: "CAT-B",
        libelle_fr: "Catégorie B",
        encours_defaut_tnd: "10000.000"
      }
    });
    const catBId = catBRes.json().id as string;

    // Cross-tenant categorie_client_id on pricing -> 404
    const crossPricing = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: headersA,
      payload: {
        article_id: ART_A,
        categorie_client_id: catBId,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "250.000",
        date_debut: "2026-01-01"
      }
    });
    expect(crossPricing.statusCode).toBe(404);

    // Valid same-tenant categorie_client_id on pricing -> 201 with categorie_client summary
    const validPricing = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: headersA,
      payload: {
        article_id: ART_A,
        categorie_client_id: catAId,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "250.000",
        date_debut: "2026-01-01"
      }
    });
    expect(validPricing.statusCode).toBe(201);
    const pricingBody = validPricing.json();
    expect(pricingBody.categorie_client_id).toBe(catAId);
    expect(pricingBody.categorie_client?.code).toBe("CAT-GC");
  });
});
