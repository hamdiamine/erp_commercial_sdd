import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { AppError } from "./lib/errors.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type { ActiveStatus } from "./generated/prisma/index.js";
import type {
  AvailablePricingArticlesFilter,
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
import { PrismaPricingRepository } from "./modules/pricing/pricing.repository.js";
import type { PrismaClient } from "./generated/prisma/index.js";
import { subtractOneCalendarDay } from "./modules/pricing/pricing.service.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const TYPE_DR = "30000000-0000-4000-8000-000000000001";
const TYPE_GOV = "30000000-0000-4000-8000-000000000002";

const FAM_A = "40000000-0000-4000-8000-000000000001";

const TVA_19_A = "50000000-0000-4000-8000-000000000001";
const TVA_13_A = "50000000-0000-4000-8000-000000000002";
const TVA_19_B = "50000000-0000-4000-8000-000000000003";

const ART_INDEXED_A = "60000000-0000-4000-8000-000000000001";
const ART_GLOBAL_A = "60000000-0000-4000-8000-000000000002";
const ART_B = "60000000-0000-4000-8000-000000000003";
const ART_FREE_A = "60000000-0000-4000-8000-000000000004";
const ART_INACTIVE_A = "60000000-0000-4000-8000-000000000005";
const ART_OBSOLETE_A = "60000000-0000-4000-8000-000000000006";

const CAT_GROSSISTE_A = "80000000-0000-4000-8000-000000000001";
const CAT_DETAIL_A = "80000000-0000-4000-8000-000000000002";

const SEC_DR_TUN_A = "70000000-0000-4000-8000-000000000001";
const SEC_GOV_TUN_A = "70000000-0000-4000-8000-000000000002";
const SEC_DR_B = "70000000-0000-4000-8000-000000000003";

class InMemoryPricingRepository implements PricingRepository {
  private readonly articles = new Map<string, { tenantId: string; rec: PricingArticleSummaryRecord }>();
  private readonly sectors = new Map<string, { tenantId: string; rec: PricingSectorSummaryRecord }>();
  private readonly customerCategories = new Map<
    string,
    { tenantId: string; rec: PricingCustomerCategorySummaryRecord }
  >();
  private readonly vats = new Map<string, PricingVatSummaryRecord>();
  private readonly pricings = new Map<
    string,
    {
      id: string;
      tenant_id: string;
      article_id: string;
      secteur_zone_id: string | null;
      categorie_client_id: string | null;
      statut: ActiveStatus;
      version_lock: number;
      created_at: Date;
      updated_at: Date;
    }
  >();
  private readonly periods = new Map<string, PricingPeriodRecord>();

  seedFixtures(): void {
    this.vats.set(TVA_19_A, {
      id: TVA_19_A,
      tenant_id: TENANT_A,
      code: "TVA-19",
      taux: "19.00",
      libelle: "TVA 19%",
      libelle_ar: null,
      statut: "ACTIF",
      version_lock: 1
    });
    this.vats.set(TVA_13_A, {
      id: TVA_13_A,
      tenant_id: TENANT_A,
      code: "TVA-13",
      taux: "13.00",
      libelle: "TVA 13%",
      libelle_ar: null,
      statut: "ACTIF",
      version_lock: 1
    });
    this.vats.set(TVA_19_B, {
      id: TVA_19_B,
      tenant_id: TENANT_B,
      code: "TVA-19",
      taux: "19.00",
      libelle: "TVA 19%",
      libelle_ar: null,
      statut: "ACTIF",
      version_lock: 1
    });

    this.articles.set(ART_INDEXED_A, {
      tenantId: TENANT_A,
      rec: {
        id: ART_INDEXED_A,
        code: "SRV-001",
        designation_fr: "Audit Technique",
        designation_ar: null,
        type_entite_indexation_id: TYPE_DR,
        famille_id: FAM_A,
        tva_defaut_id: TVA_19_A,
        statut: "ACTIF"
      }
    });
    this.articles.set(ART_GLOBAL_A, {
      tenantId: TENANT_A,
      rec: {
        id: ART_GLOBAL_A,
        code: "LIC-001",
        designation_fr: "Licence Globale",
        designation_ar: null,
        type_entite_indexation_id: null,
        famille_id: FAM_A,
        tva_defaut_id: TVA_19_A,
        statut: "ACTIF"
      }
    });
    this.articles.set(ART_B, {
      tenantId: TENANT_B,
      rec: {
        id: ART_B,
        code: "SRV-B",
        designation_fr: "Service Tenant B",
        designation_ar: null,
        type_entite_indexation_id: TYPE_DR,
        famille_id: FAM_A,
        tva_defaut_id: TVA_19_B,
        statut: "ACTIF"
      }
    });
    this.articles.set(ART_FREE_A, {
      tenantId: TENANT_A,
      rec: {
        id: ART_FREE_A,
        code: "ART-LIBRE",
        designation_fr: "Article Sans Tarif",
        designation_ar: "صنف بدون تسعيرة",
        type_entite_indexation_id: null,
        famille_id: FAM_A,
        tva_defaut_id: TVA_19_A,
        statut: "ACTIF"
      }
    });
    this.articles.set(ART_INACTIVE_A, {
      tenantId: TENANT_A,
      rec: {
        id: ART_INACTIVE_A,
        code: "ART-INACTIF",
        designation_fr: "Article Désactivé",
        designation_ar: null,
        type_entite_indexation_id: null,
        famille_id: FAM_A,
        tva_defaut_id: TVA_19_A,
        statut: "INACTIF"
      }
    });
    this.articles.set(ART_OBSOLETE_A, {
      tenantId: TENANT_A,
      rec: {
        id: ART_OBSOLETE_A,
        code: "ART-OBS",
        designation_fr: "Article Obsolète",
        designation_ar: null,
        type_entite_indexation_id: null,
        famille_id: FAM_A,
        tva_defaut_id: TVA_19_A,
        statut: "OBSOLETE"
      }
    });

    this.customerCategories.set(CAT_GROSSISTE_A, {
      tenantId: TENANT_A,
      rec: {
        id: CAT_GROSSISTE_A,
        code: "GROSSISTE",
        libelle_fr: "Grossistes",
        libelle_ar: "تجار الجملة",
        statut: "ACTIF"
      }
    });
    this.customerCategories.set(CAT_DETAIL_A, {
      tenantId: TENANT_A,
      rec: {
        id: CAT_DETAIL_A,
        code: "DETAIL",
        libelle_fr: "Détaillants",
        libelle_ar: "تجار التفصيل",
        statut: "ACTIF"
      }
    });

    this.sectors.set(SEC_DR_TUN_A, {
      tenantId: TENANT_A,
      rec: {
        id: SEC_DR_TUN_A,
        code: "DR-TUN",
        libelle_fr: "Direction Régionale Tunis",
        libelle_ar: null,
        type_entite_id: TYPE_DR,
        statut: "ACTIF"
      }
    });
    this.sectors.set(SEC_GOV_TUN_A, {
      tenantId: TENANT_A,
      rec: {
        id: SEC_GOV_TUN_A,
        code: "GOV-TUN",
        libelle_fr: "Gouvernorat de Tunis",
        libelle_ar: null,
        type_entite_id: TYPE_GOV,
        statut: "ACTIF"
      }
    });
    this.sectors.set(SEC_DR_B, {
      tenantId: TENANT_B,
      rec: {
        id: SEC_DR_B,
        code: "DR-SFAX",
        libelle_fr: "DR Sfax Tenant B",
        libelle_ar: null,
        type_entite_id: TYPE_DR,
        statut: "ACTIF"
      }
    });
  }

  private buildDetail(id: string): PricingDetailRecord | null {
    const header = this.pricings.get(id);
    if (!header) return null;
    const articleEntry = this.articles.get(header.article_id);
    if (!articleEntry) return null;
    const sectorEntry = header.secteur_zone_id ? this.sectors.get(header.secteur_zone_id) : null;
    const categoryEntry = header.categorie_client_id
      ? this.customerCategories.get(header.categorie_client_id)
      : null;
    const periods = Array.from(this.periods.values())
      .filter((p) => p.tarification_id === id && p.tenant_id === header.tenant_id)
      .sort((a, b) => b.date_debut.localeCompare(a.date_debut));
    const current_period = periods.find((p) => p.date_fin === null) ?? null;

    return {
      ...header,
      article: articleEntry.rec,
      secteur_zone: sectorEntry ? sectorEntry.rec : null,
      categorie_client: categoryEntry ? categoryEntry.rec : null,
      current_period,
      periods
    };
  }

  async findManyByTenant(tenantId: string, filter: ListPricingFilter): Promise<PricingRecord[]> {
    const result: PricingRecord[] = [];
    for (const header of this.pricings.values()) {
      if (header.tenant_id !== tenantId) continue;
      if (filter.article_id && header.article_id !== filter.article_id) continue;
      if (filter.secteur_zone_id && header.secteur_zone_id !== filter.secteur_zone_id) continue;
      if (filter.categorie_client_id && header.categorie_client_id !== filter.categorie_client_id) {
        continue;
      }
      if (filter.statut && header.statut !== filter.statut) continue;
      const detail = this.buildDetail(header.id);
      if (detail) {
        const { periods: _periods, ...summary } = detail;
        result.push(summary);
      }
    }
    return result;
  }

  async findAvailableArticles(
    tenantId: string,
    filter: AvailablePricingArticlesFilter
  ): Promise<PricingArticleSummaryRecord[]> {
    const qLower = filter.q?.toLowerCase();
    const pricedArticleIds = new Set<string>();
    for (const header of this.pricings.values()) {
      if (
        header.tenant_id === tenantId &&
        header.categorie_client_id === filter.categorie_client_id &&
        header.secteur_zone_id === filter.secteur_zone_id
      ) {
        pricedArticleIds.add(header.article_id);
      }
    }

    const result: PricingArticleSummaryRecord[] = [];
    for (const entry of this.articles.values()) {
      if (entry.tenantId !== tenantId) continue;
      if (entry.rec.statut !== "ACTIF") continue;
      if (pricedArticleIds.has(entry.rec.id)) continue;
      if (qLower) {
        const matches =
          entry.rec.code.toLowerCase().includes(qLower) ||
          entry.rec.designation_fr.toLowerCase().includes(qLower) ||
          (entry.rec.designation_ar?.toLowerCase().includes(qLower) ?? false);
        if (!matches) continue;
      }
      result.push(entry.rec);
    }

    return result.sort((a, b) => a.code.localeCompare(b.code));
  }

  async findByIdWithPeriods(tenantId: string, id: string): Promise<PricingDetailRecord | null> {
    const header = this.pricings.get(id);
    if (!header || header.tenant_id !== tenantId) return null;
    return this.buildDetail(id);
  }

  async findByAxesInTenant(
    tenantId: string,
    articleId: string,
    secteurZoneId: string | null,
    categorieClientId: string | null
  ): Promise<{ id: string } | null> {
    for (const header of this.pricings.values()) {
      if (
        header.tenant_id === tenantId &&
        header.article_id === articleId &&
        header.secteur_zone_id === secteurZoneId &&
        header.categorie_client_id === categorieClientId
      ) {
        return { id: header.id };
      }
    }
    return null;
  }

  async findPeriodsByPricingId(
    tenantId: string,
    pricingId: string
  ): Promise<PricingPeriodRecord[]> {
    return Array.from(this.periods.values())
      .filter((p) => p.tenant_id === tenantId && p.tarification_id === pricingId)
      .sort((a, b) => b.date_debut.localeCompare(a.date_debut));
  }

  async findArticleByIdAndTenant(
    tenantId: string,
    articleId: string
  ): Promise<PricingArticleSummaryRecord | null> {
    const entry = this.articles.get(articleId);
    if (!entry || entry.tenantId !== tenantId) return null;
    return entry.rec;
  }

  async findSectorByIdAndTenant(
    tenantId: string,
    sectorId: string
  ): Promise<PricingSectorSummaryRecord | null> {
    const entry = this.sectors.get(sectorId);
    if (!entry || entry.tenantId !== tenantId) return null;
    return entry.rec;
  }

  async findCustomerCategoryByIdAndTenant(
    tenantId: string,
    categoryId: string
  ): Promise<PricingCustomerCategorySummaryRecord | null> {
    const entry = this.customerCategories.get(categoryId);
    if (!entry || entry.tenantId !== tenantId) return null;
    return entry.rec;
  }

  async findVatByIdAndTenant(
    tenantId: string,
    vatId: string
  ): Promise<PricingVatSummaryRecord | null> {
    const vat = this.vats.get(vatId);
    if (!vat || vat.tenant_id !== tenantId) return null;
    return vat;
  }

  async createWithInitialPeriod(
    tenantId: string,
    input: CreatePricingWithInitialPeriodInput
  ): Promise<PricingRecord> {
    const now = new Date();
    const id = crypto.randomUUID();
    this.pricings.set(id, {
      id,
      tenant_id: tenantId,
      article_id: input.article_id,
      secteur_zone_id: input.secteur_zone_id,
      categorie_client_id: input.categorie_client_id,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    });

    const vat = this.vats.get(input.tva_id)!;
    const periodId = crypto.randomUUID();
    this.periods.set(periodId, {
      id: periodId,
      tenant_id: tenantId,
      tarification_id: id,
      tva_id: input.tva_id,
      tva: vat,
      prix_unitaire_ht: input.prix_unitaire_ht,
      date_debut: input.date_debut,
      date_fin: null,
      version_lock: 1,
      created_at: now,
      updated_at: now
    });

    const detail = this.buildDetail(id)!;
    const { periods: _periods, ...summary } = detail;
    return summary;
  }

  async openNewPeriod(
    tenantId: string,
    pricingId: string,
    input: OpenPricingPeriodRepoInput
  ): Promise<OpenPricingPeriodRepoResult> {
    const openPeriods = Array.from(this.periods.values()).filter(
      (p) => p.tenant_id === tenantId && p.tarification_id === pricingId && p.date_fin === null
    );
    const currentOpen = openPeriods[0] ?? null;

    let previousPeriodId: string | null = null;
    let previousClosedAt: string | null = null;

    if (currentOpen) {
      if (input.date_debut <= currentOpen.date_debut) {
        throw new AppError(400, "ERR-TAR-DATE-INVALID", "Invalid period start date");
      }
      this.periods.set(currentOpen.id, {
        ...currentOpen,
        date_fin: input.previous_period_closed_at,
        version_lock: currentOpen.version_lock + 1,
        updated_at: new Date()
      });
      previousPeriodId = currentOpen.id;
      previousClosedAt = input.previous_period_closed_at;
    }

    const vat = this.vats.get(input.tva_id)!;
    const now = new Date();
    const newPeriod: PricingPeriodRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      tarification_id: pricingId,
      tva_id: input.tva_id,
      tva: vat,
      prix_unitaire_ht: input.prix_unitaire_ht,
      date_debut: input.date_debut,
      date_fin: null,
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.periods.set(newPeriod.id, newPeriod);

    return {
      new_period: newPeriod,
      previous_period_id: previousPeriodId,
      previous_period_closed_at: previousClosedAt
    };
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<PricingRecord | null> {
    const existing = this.pricings.get(id);
    if (!existing || existing.tenant_id !== tenantId) return null;
    if (expectedVersionLock !== undefined && existing.version_lock !== expectedVersionLock) {
      return null;
    }
    this.pricings.set(id, {
      ...existing,
      statut,
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    });
    const detail = this.buildDetail(id)!;
    const { periods: _periods, ...summary } = detail;
    return summary;
  }
}

function tenantHeaders(tenantId = TENANT_A, userId = USER_A): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId
  };
}

describe("subtractOneCalendarDay (UTC calendar arithmetic)", () => {
  it("subtracts 1 day across month boundary", () => {
    expect(subtractOneCalendarDay("2026-07-01")).toBe("2026-06-30");
  });

  it("subtracts 1 day across year boundary (01/01/2027 -> 31/12/2026)", () => {
    expect(subtractOneCalendarDay("2027-01-01")).toBe("2026-12-31");
  });

  it("handles leap year and non-leap year February correctly", () => {
    expect(subtractOneCalendarDay("2028-03-01")).toBe("2028-02-29");
    expect(subtractOneCalendarDay("2026-03-01")).toBe("2026-02-28");
  });
});

describe("Pricing module (Lot 3B — ref_tarification & ref_tarification_periode)", () => {
  let app: FastifyInstance;
  let repo: InMemoryPricingRepository;
  let publisher: InMemoryCommercialEventPublisher;

  beforeEach(async () => {
    repo = new InMemoryPricingRepository();
    repo.seedFixtures();
    publisher = new InMemoryCommercialEventPublisher();
    app = buildApp({
      pricingRepository: repo,
      eventPublisher: publisher
    });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("validates article type_entite_indexation_id coherence on creation", async () => {
    // Mismatched entity type (GOV instead of DR) -> 400 ERR-TAR-INDEX-ENTITY-MISMATCH
    const mismatchRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_INDEXED_A,
        secteur_zone_id: SEC_GOV_TUN_A,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "450.000",
        date_debut: "2026-01-01"
      }
    });
    expect(mismatchRes.statusCode).toBe(400);
    expect(mismatchRes.json().code).toBe("ERR-TAR-INDEX-ENTITY-MISMATCH");

    // Global article with a sector -> 400 ERR-TAR-INDEX-ENTITY-MISMATCH
    const globalWithSectorRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_GLOBAL_A,
        secteur_zone_id: SEC_DR_TUN_A,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "120.000",
        date_debut: "2026-01-01"
      }
    });
    expect(globalWithSectorRes.statusCode).toBe(400);
    expect(globalWithSectorRes.json().code).toBe("ERR-TAR-INDEX-ENTITY-MISMATCH");

    // Valid creation with matching entity type (DR-TUN)
    const okRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_INDEXED_A,
        secteur_zone_id: SEC_DR_TUN_A,
        categorie_client_id: null,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "450.000",
        date_debut: "2026-01-01"
      }
    });
    expect(okRes.statusCode).toBe(201);
    const created = okRes.json();
    expect(created.article_id).toBe(ART_INDEXED_A);
    expect(created.secteur_zone_id).toBe(SEC_DR_TUN_A);
    expect(created.current_period.prix_unitaire_ht).toBe("450.000");
    expect(created.current_period.date_debut).toBe("2026-01-01");
    expect(created.current_period.date_fin).toBeNull();

    // Duplicate combination (with null categorie_client_id) -> 409 ERR-TAR-DUPLICATE
    const dupRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_INDEXED_A,
        secteur_zone_id: SEC_DR_TUN_A,
        categorie_client_id: null,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "500.000",
        date_debut: "2026-02-01"
      }
    });
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.json().code).toBe("ERR-TAR-DUPLICATE");
  });

  it("opens new periods atomically with exact J-1 closure (including year boundary) and guarantees single open period", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_INDEXED_A,
        secteur_zone_id: SEC_DR_TUN_A,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "450.000",
        date_debut: "2026-01-01"
      }
    });
    expect(createRes.statusCode).toBe(201);
    const pricingId = createRes.json().id as string;

    // Reject same date_debut -> 400 ERR-TAR-DATE-INVALID
    const sameDateRes = await app.inject({
      method: "POST",
      url: `/api/referentials/pricing/${pricingId}/periods`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        tva_id: TVA_13_A,
        prix_unitaire_ht: "460.000",
        date_debut: "2026-01-01"
      }
    });
    expect(sameDateRes.statusCode).toBe(400);
    expect(sameDateRes.json().code).toBe("ERR-TAR-DATE-INVALID");

    // Reject earlier date_debut -> 400 ERR-TAR-DATE-INVALID
    const earlierDateRes = await app.inject({
      method: "POST",
      url: `/api/referentials/pricing/${pricingId}/periods`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        tva_id: TVA_13_A,
        prix_unitaire_ht: "460.000",
        date_debut: "2025-12-15"
      }
    });
    expect(earlierDateRes.statusCode).toBe(400);
    expect(earlierDateRes.json().code).toBe("ERR-TAR-DATE-INVALID");

    // Open P2 on 2026-07-01 -> P1 auto-closed on 2026-06-30
    const p2Res = await app.inject({
      method: "POST",
      url: `/api/referentials/pricing/${pricingId}/periods`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        tva_id: TVA_13_A,
        prix_unitaire_ht: "480.500",
        date_debut: "2026-07-01"
      }
    });
    expect(p2Res.statusCode).toBe(201);
    expect(p2Res.json().date_debut).toBe("2026-07-01");
    expect(p2Res.json().date_fin).toBeNull();
    expect(p2Res.json().prix_unitaire_ht).toBe("480.500");

    // Open P3 on 2027-01-01 -> P2 auto-closed on 2026-12-31 (year boundary)
    const p3Res = await app.inject({
      method: "POST",
      url: `/api/referentials/pricing/${pricingId}/periods`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        tva_id: TVA_19_A,
        prix_unitaire_ht: "510.250",
        date_debut: "2027-01-01"
      }
    });
    expect(p3Res.statusCode).toBe(201);

    // Inspect full history sorted by date_debut DESC
    const detailRes = await app.inject({
      method: "GET",
      url: `/api/referentials/pricing/${pricingId}`,
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = detailRes.json();
    expect(detail.periods).toHaveLength(3);

    // Strictly one open period
    const openPeriods = detail.periods.filter((p: { date_fin: string | null }) => p.date_fin === null);
    expect(openPeriods).toHaveLength(1);
    expect(openPeriods[0].date_debut).toBe("2027-01-01");

    // Verify exact J-1 closures in descending chronological order
    expect(detail.periods[0]).toMatchObject({
      date_debut: "2027-01-01",
      date_fin: null,
      prix_unitaire_ht: "510.250"
    });
    expect(detail.periods[1]).toMatchObject({
      date_debut: "2026-07-01",
      date_fin: "2026-12-31",
      prix_unitaire_ht: "480.500"
    });
    expect(detail.periods[2]).toMatchObject({
      date_debut: "2026-01-01",
      date_fin: "2026-06-30",
      prix_unitaire_ht: "450.000"
    });

    // Verify Kafka audit events
    const openedEvents = publisher.events.filter(
      (e) => e.event_type === "commercial.referential.pricing_period_opened"
    );
    expect(openedEvents).toHaveLength(3);
    const lastOpened = openedEvents[2];
    if (lastOpened?.event_type === "commercial.referential.pricing_period_opened") {
      expect(lastOpened.payload.previous_period_closed_at).toBe("2026-12-31");
      expect(lastOpened.payload.new_date_debut).toBe("2027-01-01");
      expect(lastOpened.payload.prix_unitaire_ht).toBe("510.250");
    }

    // No mutation/deletion endpoint exists on closed periods
    const deletePeriodRes = await app.inject({
      method: "DELETE",
      url: `/api/referentials/pricing/${pricingId}/periods/${detail.periods[2].id}`,
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(deletePeriodRes.statusCode).toBe(404);
  });

  it("enforces strict multi-tenant isolation across reads, creation, and period opening", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_GLOBAL_A,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "250.000",
        date_debut: "2026-01-01"
      }
    });
    expect(createRes.statusCode).toBe(201);
    const pricingIdA = createRes.json().id as string;

    // Tenant B list does not leak Tenant A pricing
    const listB = await app.inject({
      method: "GET",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_B, USER_B)
    });
    expect(listB.statusCode).toBe(200);
    expect(listB.json().data).toHaveLength(0);

    // Tenant B cannot read detail of Tenant A pricing
    const detailB = await app.inject({
      method: "GET",
      url: `/api/referentials/pricing/${pricingIdA}`,
      headers: tenantHeaders(TENANT_B, USER_B)
    });
    expect(detailB.statusCode).toBe(404);

    // Tenant B cannot open a period on Tenant A pricing
    const openB = await app.inject({
      method: "POST",
      url: `/api/referentials/pricing/${pricingIdA}/periods`,
      headers: tenantHeaders(TENANT_B, USER_B),
      payload: {
        tva_id: TVA_19_B,
        prix_unitaire_ht: "999.000",
        date_debut: "2026-08-01"
      }
    });
    expect(openB.statusCode).toBe(404);

    // Tenant A cannot create pricing referencing Tenant B's sector
    const crossSectorRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_INDEXED_A,
        secteur_zone_id: SEC_DR_B,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "300.000",
        date_debut: "2026-01-01"
      }
    });
    expect(crossSectorRes.statusCode).toBe(404);
  });

  it("filters available articles contextually by global scope, customer category, entity, status, search q, and tenant_id", async () => {
    // 1. Create a global pricing (categorie = null, entite = null) for ART_GLOBAL_A (LIC-001)
    const createGlobalRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_GLOBAL_A,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "200.000",
        date_debut: "2026-01-01"
      }
    });
    expect(createGlobalRes.statusCode).toBe(201);

    // 2. Create a category-specific pricing (categorie = GROSSISTE, entite = null) for ART_INDEXED_A (SRV-001)
    const createCatRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_INDEXED_A,
        categorie_client_id: CAT_GROSSISTE_A,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "180.000",
        date_debut: "2026-01-01"
      }
    });
    expect(createCatRes.statusCode).toBe(201);

    // 3. Create an entity-specific pricing (categorie = null, entite = SEC_DR_TUN_A) for ART_INDEXED_A
    const createEntityRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        article_id: ART_INDEXED_A,
        secteur_zone_id: SEC_DR_TUN_A,
        tva_id: TVA_19_A,
        prix_unitaire_ht: "190.000",
        date_debut: "2026-01-01"
      }
    });
    expect(createEntityRes.statusCode).toBe(201);

    // 4. Create a global pricing in Tenant B for ART_B
    const createTenantBRes = await app.inject({
      method: "POST",
      url: "/api/referentials/pricing",
      headers: tenantHeaders(TENANT_B, USER_B),
      payload: {
        article_id: ART_B,
        tva_id: TVA_19_B,
        prix_unitaire_ht: "300.000",
        date_debut: "2026-01-01"
      }
    });
    expect(createTenantBRes.statusCode).toBe(201);

    // A. Default global scope (null, null):
    // - excludes ART_GLOBAL_A (already globally priced)
    // - includes ART_INDEXED_A (only has GROSSISTE and SEC_DR_TUN_A pricings, no global) & ART_FREE_A
    // - excludes ART_INACTIVE_A, ART_OBSOLETE_A, and ART_B (Tenant B)
    const globalRes = await app.inject({
      method: "GET",
      url: "/api/referentials/pricing/available-articles",
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(globalRes.statusCode).toBe(200);
    const globalCodes = (globalRes.json().data as Array<{ code: string }>).map((a) => a.code);
    expect(globalCodes).toEqual(["ART-LIBRE", "SRV-001"]);

    // B. Filter by categorieClientId = CAT_GROSSISTE_A:
    // - ART_GLOBAL_A (LIC-001) REAPPEARS (only has global pricing, not GROSSISTE)
    // - ART_FREE_A (ART-LIBRE) is present
    // - ART_INDEXED_A (SRV-001) is EXCLUDED (already priced for GROSSISTE)
    // - INACTIF & OBSOLETE remain excluded
    const catARes = await app.inject({
      method: "GET",
      url: `/api/referentials/pricing/available-articles?categorieClientId=${CAT_GROSSISTE_A}`,
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(catARes.statusCode).toBe(200);
    const catACodes = (catARes.json().data as Array<{ code: string }>).map((a) => a.code);
    expect(catACodes).toEqual(["ART-LIBRE", "LIC-001"]);

    // C. Filter by categorieClientId = CAT_DETAIL_A:
    // - ART_INDEXED_A (SRV-001) REAPPEARS (no pricing for DETAIL)
    const catBRes = await app.inject({
      method: "GET",
      url: `/api/referentials/pricing/available-articles?categorieClientId=${CAT_DETAIL_A}`,
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(catBRes.statusCode).toBe(200);
    const catBCodes = (catBRes.json().data as Array<{ code: string }>).map((a) => a.code);
    expect(catBCodes).toEqual(["ART-LIBRE", "LIC-001", "SRV-001"]);

    // D. Filter by entiteIndexationId = SEC_DR_TUN_A:
    // - ART_INDEXED_A (SRV-001) is EXCLUDED for (null, SEC_DR_TUN_A)
    const entityRes = await app.inject({
      method: "GET",
      url: `/api/referentials/pricing/available-articles?entiteIndexationId=${SEC_DR_TUN_A}`,
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(entityRes.statusCode).toBe(200);
    const entityCodes = (entityRes.json().data as Array<{ code: string }>).map((a) => a.code);
    expect(entityCodes).toEqual(["ART-LIBRE", "LIC-001"]);

    // E. Case-insensitive search q on code / designation_fr / designation_ar
    const searchCodeRes = await app.inject({
      method: "GET",
      url: `/api/referentials/pricing/available-articles?categorieClientId=${CAT_GROSSISTE_A}&q=lic`,
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(searchCodeRes.statusCode).toBe(200);
    expect((searchCodeRes.json().data as Array<{ code: string }>).map((a) => a.code)).toEqual([
      "LIC-001"
    ]);

    const searchArRes = await app.inject({
      method: "GET",
      url: `/api/referentials/pricing/available-articles?q=${encodeURIComponent("بدون")}`,
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(searchArRes.statusCode).toBe(200);
    expect((searchArRes.json().data as Array<{ code: string }>).map((a) => a.code)).toEqual([
      "ART-LIBRE"
    ]);

    // F. Strict tenant_id isolation: Tenant B excludes ART_B (globally priced) and never sees Tenant A articles
    const tenantBGlobalRes = await app.inject({
      method: "GET",
      url: "/api/referentials/pricing/available-articles",
      headers: tenantHeaders(TENANT_B, USER_B)
    });
    expect(tenantBGlobalRes.statusCode).toBe(200);
    expect(tenantBGlobalRes.json().data).toEqual([]);

    // G. Invalid UUID query parameter returns 400 Bad Request
    const invalidUuidRes = await app.inject({
      method: "GET",
      url: "/api/referentials/pricing/available-articles?categorieClientId=not-a-uuid",
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(invalidUuidRes.statusCode).toBe(400);
  });

  it("builds the exact tenant-isolated Prisma query in PrismaPricingRepository.findAvailableArticles", async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: ART_GLOBAL_A,
        code: "LIC-001",
        designation_fr: "Licence Globale",
        designation_ar: null,
        type_entite_indexation_id: null,
        famille_id: FAM_A,
        statut: "ACTIF",
        famille: { tva_defaut_id: TVA_19_A }
      }
    ]);

    const mockPrisma = {
      articleService: { findMany }
    } as unknown as PrismaClient;

    const prismaRepo = new PrismaPricingRepository(mockPrisma);
    const items = await prismaRepo.findAvailableArticles(TENANT_A, {
      q: "LIC",
      categorie_client_id: CAT_GROSSISTE_A,
      secteur_zone_id: null
    });

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        tenant_id: TENANT_A,
        statut: "ACTIF",
        OR: [
          { code: { contains: "LIC", mode: "insensitive" } },
          { designation_fr: { contains: "LIC", mode: "insensitive" } },
          { designation_ar: { contains: "LIC", mode: "insensitive" } }
        ],
        pricings: {
          none: {
            tenant_id: TENANT_A,
            categorie_client_id: CAT_GROSSISTE_A,
            secteur_zone_id: null
          }
        }
      },
      select: {
        id: true,
        code: true,
        designation_fr: true,
        designation_ar: true,
        type_entite_indexation_id: true,
        famille_id: true,
        statut: true,
        famille: {
          select: { tva_defaut_id: true }
        }
      },
      orderBy: [{ code: "asc" }]
    });

    expect(items).toEqual([
      {
        id: ART_GLOBAL_A,
        code: "LIC-001",
        designation_fr: "Licence Globale",
        designation_ar: null,
        type_entite_indexation_id: null,
        famille_id: FAM_A,
        tva_defaut_id: TVA_19_A,
        statut: "ACTIF"
      }
    ]);
  });
});
