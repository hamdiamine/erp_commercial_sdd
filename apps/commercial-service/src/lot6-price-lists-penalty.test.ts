import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import type { ActiveStatus, PriceListStatus } from "./generated/prisma/index.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import { evaluatePenaltyExpression, parsePenaltyExpression } from "./lib/penalty-ast.js";
import type {
  CreatePenaltyFormulaData,
  ListPenaltyFormulasFilter,
  PenaltyFormulaRecord,
  PenaltyFormulasRepository,
  UpdatePenaltyFormulaData
} from "./modules/penalty-formulas/penalty-formulas.repository.js";
import type {
  CreatePriceListData,
  CustomerLookup,
  ListPriceListsFilter,
  PriceListRecord,
  PriceListsRepository,
  StandardPricingLookup,
  UpdatePriceListData
} from "./modules/price-lists/price-lists.repository.js";
import { applyRevisionPctHalfUp } from "./modules/price-lists/price-lists.service.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const ARTICLE_A1 = "33333333-3333-4333-8333-333333333331";
const ARTICLE_A2 = "33333333-3333-4333-8333-333333333332";
const ARTICLE_B1 = "33333333-3333-4333-8333-333333333339";

const CAT_A1 = "44444444-4444-4444-8444-444444444441";
const CAT_B1 = "44444444-4444-4444-8444-444444444449";

const CLIENT_A1 = "55555555-5555-4555-8555-555555555551";
const SECTOR_A1 = "66666666-6666-4666-8666-666666666661";

function headersFor(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

class InMemoryPriceListsRepository implements PriceListsRepository {
  private readonly items: PriceListRecord[] = [];
  private readonly articlesByTenant = new Map<string, Set<string>>([
    [TENANT_A, new Set([ARTICLE_A1, ARTICLE_A2])],
    [TENANT_B, new Set([ARTICLE_B1])]
  ]);
  private readonly categoriesByTenant = new Map<string, Set<string>>([
    [TENANT_A, new Set([CAT_A1])],
    [TENANT_B, new Set([CAT_B1])]
  ]);
  private readonly customersByTenant = new Map<string, Map<string, CustomerLookup>>([
    [
      TENANT_A,
      new Map([
        [
          CLIENT_A1,
          {
            id: CLIENT_A1,
            categorie_client_id: CAT_A1,
            secteur_zone_id: SECTOR_A1
          }
        ]
      ])
    ],
    [TENANT_B, new Map()]
  ]);

  async list(tenantId: string, filter: ListPriceListsFilter): Promise<PriceListRecord[]> {
    return this.items
      .filter((item) => {
        if (item.tenant_id !== tenantId) return false;
        if (filter.portee && item.portee !== filter.portee) return false;
        if (filter.clientId && item.client_id !== filter.clientId) return false;
        if (filter.categorieClientId && item.categorie_client_id !== filter.categorieClientId) {
          return false;
        }
        if (filter.statut && item.statut !== filter.statut) return false;
        if (filter.validOn) {
          if (item.date_debut > filter.validOn || item.date_fin < filter.validOn) return false;
        }
        if (filter.search) {
          const needle = filter.search.toLowerCase();
          if (
            !item.code.toLowerCase().includes(needle) &&
            !item.intitule.toLowerCase().includes(needle)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async findById(tenantId: string, id: string): Promise<PriceListRecord | null> {
    return this.items.find((i) => i.tenant_id === tenantId && i.id === id) ?? null;
  }

  async findByCode(tenantId: string, code: string): Promise<PriceListRecord | null> {
    return this.items.find((i) => i.tenant_id === tenantId && i.code === code) ?? null;
  }

  async findCustomer(tenantId: string, clientId: string): Promise<CustomerLookup | null> {
    return this.customersByTenant.get(tenantId)?.get(clientId) ?? null;
  }

  async customerCategoryExists(tenantId: string, categoryId: string): Promise<boolean> {
    return this.categoriesByTenant.get(tenantId)?.has(categoryId) ?? false;
  }

  async findExistingArticleIds(
    tenantId: string,
    articleIds: readonly string[]
  ): Promise<Set<string>> {
    const allowed = this.articlesByTenant.get(tenantId) ?? new Set<string>();
    return new Set(articleIds.filter((id) => allowed.has(id)));
  }

  async create(data: CreatePriceListData): Promise<PriceListRecord> {
    const id = crypto.randomUUID();
    const now = new Date();
    const record: PriceListRecord = {
      id,
      tenant_id: data.tenant_id,
      code: data.code,
      intitule: data.intitule,
      portee: data.portee,
      client_id: data.client_id,
      categorie_client_id: data.categorie_client_id,
      devis_origine_id: null,
      devise: data.devise,
      date_debut: data.date_debut,
      date_fin: data.date_fin,
      statut: data.statut,
      created_at: now,
      created_by: data.created_by,
      updated_at: now,
      updated_by: data.updated_by,
      version_lock: 1,
      lignes: data.lignes.map((l) => ({
        id: crypto.randomUUID(),
        tenant_id: data.tenant_id,
        fiche_tarif_id: id,
        article_id: l.article_id,
        qte_min: l.qte_min,
        qte_max: l.qte_max,
        prix_unitaire_ht: l.prix_unitaire_ht,
        taux_remise_pct: l.taux_remise_pct
      }))
    };
    this.items.push(record);
    return record;
  }

  async update(tenantId: string, id: string, data: UpdatePriceListData): Promise<PriceListRecord> {
    const idx = this.items.findIndex((i) => i.tenant_id === tenantId && i.id === id);
    if (idx < 0) throw new Error("Not found");
    const prev = this.items[idx]!;
    const updated: PriceListRecord = {
      ...prev,
      intitule: data.intitule ?? prev.intitule,
      portee: data.portee ?? prev.portee,
      client_id: data.client_id !== undefined ? data.client_id : prev.client_id,
      categorie_client_id:
        data.categorie_client_id !== undefined
          ? data.categorie_client_id
          : prev.categorie_client_id,
      devise: data.devise ?? prev.devise,
      date_debut: data.date_debut ?? prev.date_debut,
      date_fin: data.date_fin ?? prev.date_fin,
      statut: data.statut ?? prev.statut,
      lignes:
        data.lignes !== undefined
          ? data.lignes.map((l) => ({
              id: crypto.randomUUID(),
              tenant_id: tenantId,
              fiche_tarif_id: id,
              article_id: l.article_id,
              qte_min: l.qte_min,
              qte_max: l.qte_max,
              prix_unitaire_ht: l.prix_unitaire_ht,
              taux_remise_pct: l.taux_remise_pct
            }))
          : prev.lignes,
      updated_at: new Date(),
      updated_by: data.updated_by,
      version_lock: prev.version_lock + 1
    };
    this.items[idx] = updated;
    return updated;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: PriceListStatus,
    updatedBy: string
  ): Promise<PriceListRecord> {
    return this.update(tenantId, id, { statut, updated_by: updatedBy });
  }

  async findActivePriceListsForResolution(
    tenantId: string,
    articleId: string,
    clientId: string,
    categorieClientId: string,
    date: Date
  ): Promise<PriceListRecord[]> {
    return this.items.filter((item) => {
      if (item.tenant_id !== tenantId || item.statut !== "ACTIVE") return false;
      if (item.date_debut > date || item.date_fin < date) return false;
      const matchesTarget =
        ((item.portee === "CLIENT" || item.portee === "CONTRAT") && item.client_id === clientId) ||
        (item.portee === "CATEGORIE_CLIENT" && item.categorie_client_id === categorieClientId) ||
        item.portee === "GLOBAL";
      if (!matchesTarget) return false;
      return item.lignes.some((l) => l.article_id === articleId);
    });
  }

  async findStandardPricingForResolution(
    tenantId: string,
    articleId: string
  ): Promise<StandardPricingLookup | null> {
    if (tenantId === TENANT_A && articleId === ARTICLE_A1) {
      return { prix_unitaire_ht: "100.000" };
    }
    return null;
  }
}

class InMemoryPenaltyFormulasRepository implements PenaltyFormulasRepository {
  private readonly items: PenaltyFormulaRecord[] = [];

  async list(
    tenantId: string,
    filter: ListPenaltyFormulasFilter
  ): Promise<PenaltyFormulaRecord[]> {
    return this.items
      .filter((item) => {
        if (item.tenant_id !== tenantId) return false;
        if (filter.statut && item.statut !== filter.statut) return false;
        if (filter.search) {
          const needle = filter.search.toLowerCase();
          if (
            !item.code.toLowerCase().includes(needle) &&
            !item.intitule.toLowerCase().includes(needle)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async findById(tenantId: string, id: string): Promise<PenaltyFormulaRecord | null> {
    return this.items.find((i) => i.tenant_id === tenantId && i.id === id) ?? null;
  }

  async findByCode(tenantId: string, code: string): Promise<PenaltyFormulaRecord | null> {
    return this.items.find((i) => i.tenant_id === tenantId && i.code === code) ?? null;
  }

  async create(data: CreatePenaltyFormulaData): Promise<PenaltyFormulaRecord> {
    const now = new Date();
    const record: PenaltyFormulaRecord = {
      id: crypto.randomUUID(),
      tenant_id: data.tenant_id,
      code: data.code,
      intitule: data.intitule,
      expression: data.expression,
      taux_fixe_pct: data.taux_fixe_pct,
      plafond_pct: data.plafond_pct,
      jours_franchise: data.jours_franchise,
      modifiable_facture: data.modifiable_facture,
      statut: "ACTIF",
      created_at: now,
      created_by: data.created_by,
      updated_at: now,
      updated_by: data.updated_by,
      version_lock: 1
    };
    this.items.push(record);
    return record;
  }

  async update(
    tenantId: string,
    id: string,
    data: UpdatePenaltyFormulaData
  ): Promise<PenaltyFormulaRecord> {
    const idx = this.items.findIndex((i) => i.tenant_id === tenantId && i.id === id);
    if (idx < 0) throw new Error("Not found");
    const prev = this.items[idx]!;
    const updated: PenaltyFormulaRecord = {
      ...prev,
      intitule: data.intitule ?? prev.intitule,
      expression: data.expression ?? prev.expression,
      taux_fixe_pct: data.taux_fixe_pct ?? prev.taux_fixe_pct,
      plafond_pct: data.plafond_pct ?? prev.plafond_pct,
      jours_franchise: data.jours_franchise ?? prev.jours_franchise,
      modifiable_facture: data.modifiable_facture ?? prev.modifiable_facture,
      updated_at: new Date(),
      updated_by: data.updated_by,
      version_lock: prev.version_lock + 1
    };
    this.items[idx] = updated;
    return updated;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string
  ): Promise<PenaltyFormulaRecord> {
    const idx = this.items.findIndex((i) => i.tenant_id === tenantId && i.id === id);
    if (idx < 0) throw new Error("Not found");
    const prev = this.items[idx]!;
    const updated: PenaltyFormulaRecord = {
      ...prev,
      statut,
      updated_at: new Date(),
      updated_by: updatedBy,
      version_lock: prev.version_lock + 1
    };
    this.items[idx] = updated;
    return updated;
  }
}

describe("Unit — Penalty AST Parser & Evaluator (zero eval)", () => {
  it("evaluates PEN-PUB-01 accurately in millimes (10000.000 TND, 12 jours => 120.000 TND)", () => {
    const res = evaluatePenaltyExpression({
      expression: "MIN(MONTANT_HT * 0.001 * NB_JOURS_RETARD, MONTANT_HT * 0.05)",
      montantHtTnd: "10000.000",
      nbJoursRetard: 12,
      joursFranchise: 0
    });
    expect(res).toEqual({
      penalite_tnd: "120.000",
      nb_jours_retard_effectif: 12
    });
  });

  it("caps PEN-PUB-01 at 5% when delay is large (100 jours => 500.000 TND)", () => {
    const res = evaluatePenaltyExpression({
      expression: "MIN(MONTANT_HT * 0.001 * NB_JOURS_RETARD, MONTANT_HT * 0.05)",
      montantHtTnd: "10000.000",
      nbJoursRetard: 100,
      joursFranchise: 0
    });
    expect(res).toEqual({
      penalite_tnd: "500.000",
      nb_jours_retard_effectif: 100
    });
  });

  it("applies jours_franchise accurately on PEN-FORF", () => {
    const res = evaluatePenaltyExpression({
      expression: "50 + 10 * NB_JOURS_RETARD",
      montantHtTnd: "1000.000",
      nbJoursRetard: 8,
      joursFranchise: 5
    });
    expect(res).toEqual({
      penalite_tnd: "80.000",
      nb_jours_retard_effectif: 3
    });
  });

  it("supports MAX, ROUND, and all whitelisted variables", () => {
    const res = evaluatePenaltyExpression({
      expression: "MAX(ROUND(MONTANT_TTC * (TAUX_FIXE / 100) * NB_JOURS_RETARD), PLAFOND_PCT)",
      montantHtTnd: "1000.000",
      montantTtcTnd: "1190.000",
      nbJoursRetard: 3,
      tauxFixePct: 0.1,
      plafondPct: 5,
      joursFranchise: 0
    });
    expect(res.penalite_tnd).toBe("5.000");
  });

  it("rejects unknown variables, unknown functions, wrong arity, and injection attempts (ERR-PEN-001)", () => {
    const badExpressions = [
      "process.exit(1)",
      "MONTANT_SECRET * 2",
      "EVAL(1 + 1)",
      "MIN(10)",
      "ROUND(10, 2)",
      "10 + ; alert(1)",
      "globalThis",
      "MONTANT_HT ** 2",
      ""
    ];
    for (const expr of badExpressions) {
      expect(() => parsePenaltyExpression(expr)).toThrowError(/ERR-PEN-001|./);
      try {
        parsePenaltyExpression(expr);
      } catch (err: unknown) {
        expect((err as { code?: string }).code).toBe("ERR-PEN-001");
      }
    }
  });

  it("detects division by zero (ERR-PEN-DIV-ZERO)", () => {
    try {
      evaluatePenaltyExpression({
        expression: "MONTANT_HT / NB_JOURS_RETARD",
        montantHtTnd: "1000.000",
        nbJoursRetard: 0,
        joursFranchise: 0
      });
      expect.fail("Should have thrown ERR-PEN-DIV-ZERO");
    } catch (err: unknown) {
      expect((err as { code?: string }).code).toBe("ERR-PEN-DIV-ZERO");
    }
  });

  it("applies Half-Up revision_pct rounding in millimes", () => {
    expect(applyRevisionPctHalfUp("100.000", 5)).toBe("105.000");
    expect(applyRevisionPctHalfUp("33.333", 10)).toBe("36.666");
    expect(applyRevisionPctHalfUp("10.005", 10)).toBe("11.006");
  });
});

describe("Integration — Lot 6 : Price Lists & Penalty Formulas", () => {
  it("enforces tenant isolation, code uniqueness, overlap detection (ERR-TAR-001), empty activation (ERR-TAR-EMPTY), duplication, and priority resolution", async () => {
    const eventPublisher = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      eventPublisher,
      priceListsRepository: new InMemoryPriceListsRepository(),
      penaltyFormulasRepository: new InMemoryPenaltyFormulasRepository()
    });

    // 1. Reject overlapping tiers [1..10] and [5..20] on same article (ERR-TAR-001)
    const overlapRes = await app.inject({
      method: "POST",
      url: "/api/referentials/price-lists",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "tar-2026-bad",
        intitule: "Tarif Chevauchant",
        portee: "GLOBAL",
        date_debut: "2026-01-01",
        date_fin: "2026-12-31",
        lignes: [
          {
            article_id: ARTICLE_A1,
            qte_min: "1.000",
            qte_max: "10.000",
            prix_unitaire_ht: "100.000",
            taux_remise_pct: "0.00"
          },
          {
            article_id: ARTICLE_A1,
            qte_min: "5.000",
            qte_max: "20.000",
            prix_unitaire_ht: "90.000",
            taux_remise_pct: "5.00"
          }
        ]
      }
    });
    expect(overlapRes.statusCode).toBe(400);
    expect(overlapRes.json().code).toBe("ERR-TAR-001");

    // 2. Reject empty activation (ERR-TAR-EMPTY)
    const emptyCreateRes = await app.inject({
      method: "POST",
      url: "/api/referentials/price-lists",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "tar-empty",
        intitule: "Tarif Vide",
        portee: "GLOBAL",
        date_debut: "2026-01-01",
        date_fin: "2026-12-31",
        lignes: []
      }
    });
    expect(emptyCreateRes.statusCode).toBe(201);
    const emptyId = emptyCreateRes.json().id as string;
    expect(emptyCreateRes.json().code).toBe("TAR-EMPTY");

    const activateEmptyRes = await app.inject({
      method: "POST",
      url: `/api/referentials/price-lists/${emptyId}/activate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(activateEmptyRes.statusCode).toBe(400);
    expect(activateEmptyRes.json().code).toBe("ERR-TAR-EMPTY");

    // 3. Code uniqueness within tenant (409) & independence across tenants (201)
    const dupCodeA = await app.inject({
      method: "POST",
      url: "/api/referentials/price-lists",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "TAR-EMPTY",
        intitule: "Doublon",
        portee: "GLOBAL",
        date_debut: "2026-01-01",
        date_fin: "2026-12-31",
        lignes: []
      }
    });
    expect(dupCodeA.statusCode).toBe(409);

    const sameCodeB = await app.inject({
      method: "POST",
      url: "/api/referentials/price-lists",
      headers: headersFor(TENANT_B, USER_B),
      payload: {
        code: "TAR-EMPTY",
        intitule: "Tarif Tenant B",
        portee: "GLOBAL",
        date_debut: "2026-01-01",
        date_fin: "2026-12-31",
        lignes: []
      }
    });
    expect(sameCodeB.statusCode).toBe(201);

    // Cross-tenant GET must return 404
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/referentials/price-lists/${emptyId}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossGet.statusCode).toBe(404);

    // 4. Create CLIENT price list with valid non-overlapping tiers, activate & resolve
    const clientPlRes = await app.inject({
      method: "POST",
      url: "/api/referentials/price-lists",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "tar-cli-a1",
        intitule: "Tarif Client A1",
        portee: "CLIENT",
        client_id: CLIENT_A1,
        date_debut: "2026-01-01",
        date_fin: "2026-12-31",
        lignes: [
          {
            article_id: ARTICLE_A1,
            qte_min: "1.000",
            qte_max: "10.000",
            prix_unitaire_ht: "85.000",
            taux_remise_pct: "5.00"
          },
          {
            article_id: ARTICLE_A1,
            qte_min: "10.001",
            qte_max: "50.000",
            prix_unitaire_ht: "80.000",
            taux_remise_pct: "7.50"
          }
        ]
      }
    });
    expect(clientPlRes.statusCode).toBe(201);
    const clientPlId = clientPlRes.json().id as string;

    const activateRes = await app.inject({
      method: "POST",
      url: `/api/referentials/price-lists/${clientPlId}/activate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(activateRes.statusCode).toBe(200);
    expect(activateRes.json().statut).toBe("ACTIVE");

    const resolveRes = await app.inject({
      method: "POST",
      url: "/api/referentials/price-lists/resolve",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_A1,
        article_id: ARTICLE_A1,
        quantity: "3.000",
        date: "2026-06-15"
      }
    });
    expect(resolveRes.statusCode).toBe(200);
    expect(resolveRes.json()).toEqual({
      source: "CLIENT",
      price_list_id: clientPlId,
      prix_unitaire_ht: "85.000",
      taux_remise_pct: "5.00"
    });

    // 5. Duplicate with +10% revision -> BROUILLON with revised prices
    const duplicateRes = await app.inject({
      method: "POST",
      url: `/api/referentials/price-lists/${clientPlId}/duplicate`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "tar-cli-a1-2027",
        intitule: "Tarif Client A1 2027",
        date_debut: "2027-01-01",
        date_fin: "2027-12-31",
        revision_pct: 10
      }
    });
    expect(duplicateRes.statusCode).toBe(201);
    const dupBody = duplicateRes.json();
    expect(dupBody.code).toBe("TAR-CLI-A1-2027");
    expect(dupBody.statut).toBe("BROUILLON");
    expect(dupBody.lignes[0].prix_unitaire_ht).toBe("93.500");
    expect(dupBody.lignes[1].prix_unitaire_ht).toBe("88.000");

    // Verify Kafka audit events published
    expect(
      eventPublisher.events.some(
        (e) =>
          e.event_type === "commercial.referential.status_changed" &&
          e.payload.entity_type === "PRICE_LIST" &&
          e.payload.new_status === "ACTIVE"
      )
    ).toBe(true);

    await app.close();
  });

  it("validates AST, simulates accurately, blocks injection/div-zero, and isolates tenants on penalty-formulas", async () => {
    const eventPublisher = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      eventPublisher,
      priceListsRepository: new InMemoryPriceListsRepository(),
      penaltyFormulasRepository: new InMemoryPenaltyFormulasRepository()
    });

    // 1. Create valid PEN-PUB-01
    const createRes = await app.inject({
      method: "POST",
      url: "/api/referentials/penalty-formulas",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "pen-pub-01",
        intitule: "Pénalité Marchés Publics",
        expression: "MIN(MONTANT_HT * 0.001 * NB_JOURS_RETARD, MONTANT_HT * 0.05)",
        taux_fixe_pct: 0.1,
        plafond_pct: 5,
        jours_franchise: 0,
        modifiable_facture: true
      }
    });
    expect(createRes.statusCode).toBe(201);
    const formulaId = createRes.json().id as string;
    expect(createRes.json().code).toBe("PEN-PUB-01");

    // 2. Simulate PEN-PUB-01: 10000.000 TND & 12 jours => 120.000 TND
    const simRes = await app.inject({
      method: "POST",
      url: "/api/referentials/penalty-formulas/simulate",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        expression: "MIN(MONTANT_HT * 0.001 * NB_JOURS_RETARD, MONTANT_HT * 0.05)",
        montant_ht_tnd: "10000.000",
        nb_jours_retard: 12,
        jours_franchise: 0
      }
    });
    expect(simRes.statusCode).toBe(200);
    expect(simRes.json()).toEqual({
      penalite_tnd: "120.000",
      nb_jours_retard_effectif: 12
    });

    // 3. Reject injection on create (ERR-PEN-001)
    const injRes = await app.inject({
      method: "POST",
      url: "/api/referentials/penalty-formulas",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "pen-evil",
        intitule: "Injection",
        expression: "process.exit(1)",
        plafond_pct: 5,
        jours_franchise: 0
      }
    });
    expect(injRes.statusCode).toBe(400);
    expect(injRes.json().code).toBe("ERR-PEN-001");

    // 4. Reject division by zero on simulate (ERR-PEN-DIV-ZERO)
    const divZeroRes = await app.inject({
      method: "POST",
      url: "/api/referentials/penalty-formulas/simulate",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        expression: "MONTANT_HT / NB_JOURS_RETARD",
        montant_ht_tnd: "10000.000",
        nb_jours_retard: 0,
        jours_franchise: 0
      }
    });
    expect(divZeroRes.statusCode).toBe(400);
    expect(divZeroRes.json().code).toBe("ERR-PEN-DIV-ZERO");

    // 5. Tenant isolation & logical deactivation
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/referentials/penalty-formulas/${formulaId}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossGet.statusCode).toBe(404);

    const statusRes = await app.inject({
      method: "PATCH",
      url: `/api/referentials/penalty-formulas/${formulaId}/status`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { statut: "INACTIF" }
    });
    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.json().statut).toBe("INACTIF");

    expect(
      eventPublisher.events.some(
        (e) =>
          e.event_type === "commercial.referential.status_changed" &&
          e.payload.entity_type === "PENALTY_FORMULA" &&
          e.payload.new_status === "INACTIF"
      )
    ).toBe(true);

    await app.close();
  });
});
