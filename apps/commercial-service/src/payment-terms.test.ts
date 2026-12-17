import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type { ActiveStatus } from "./generated/prisma/index.js";
import type {
  CreatePaymentTermRepoInput,
  ListPaymentTermsFilters,
  PaymentTermRecord,
  PaymentTermsRepository,
  UpdatePaymentTermRepoInput
} from "./modules/payment-terms/payment-terms.repository.js";
import {
  calculateDueDate,
  calculatePaymentScheduleDueDates
} from "./modules/payment-terms/payment-terms.service.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

class InMemoryPaymentTermsRepository implements PaymentTermsRepository {
  private readonly rows = new Map<string, PaymentTermRecord>();

  async findManyByTenant(
    tenantId: string,
    filters: ListPaymentTermsFilters = {}
  ): Promise<PaymentTermRecord[]> {
    return Array.from(this.rows.values()).filter(
      (r) =>
        r.tenant_id === tenantId &&
        (!filters.mode_reglement || r.mode_reglement === filters.mode_reglement) &&
        (!filters.base_calcul_echeance ||
          r.base_calcul_echeance === filters.base_calcul_echeance) &&
        (!filters.statut || r.statut === filters.statut)
    );
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<PaymentTermRecord | null> {
    const r = this.rows.get(id);
    if (!r || r.tenant_id !== tenantId) return null;
    return r;
  }

  async findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<PaymentTermRecord | null> {
    const upper = normalizedCode.toUpperCase();
    for (const r of this.rows.values()) {
      if (r.tenant_id === tenantId && r.code.toUpperCase() === upper && r.id !== excludeId) {
        return r;
      }
    }
    return null;
  }

  async create(tenantId: string, input: CreatePaymentTermRepoInput): Promise<PaymentTermRecord> {
    const now = new Date();
    const record: PaymentTermRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      code: input.code,
      libelle_fr: input.libelle_fr,
      libelle_ar: input.libelle_ar,
      mode_reglement: input.mode_reglement,
      base_calcul_echeance: input.base_calcul_echeance,
      nb_jours: input.nb_jours,
      fin_de_mois: input.fin_de_mois,
      nb_echeances: input.nb_echeances,
      tranches_json: input.tranches_json,
      taux_rs_defaut: input.taux_rs_defaut,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.rows.set(record.id, record);
    return record;
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdatePaymentTermRepoInput
  ): Promise<PaymentTermRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (
      input.expected_version_lock !== undefined &&
      existing.version_lock !== input.expected_version_lock
    ) {
      return null;
    }
    const updated: PaymentTermRecord = {
      ...existing,
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
      ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
      ...(input.mode_reglement !== undefined ? { mode_reglement: input.mode_reglement } : {}),
      ...(input.base_calcul_echeance !== undefined
        ? { base_calcul_echeance: input.base_calcul_echeance }
        : {}),
      ...(input.nb_jours !== undefined ? { nb_jours: input.nb_jours } : {}),
      ...(input.fin_de_mois !== undefined ? { fin_de_mois: input.fin_de_mois } : {}),
      ...(input.nb_echeances !== undefined ? { nb_echeances: input.nb_echeances } : {}),
      ...(input.tranches_json !== undefined ? { tranches_json: input.tranches_json } : {}),
      ...(input.taux_rs_defaut !== undefined ? { taux_rs_defaut: input.taux_rs_defaut } : {}),
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.rows.set(id, updated);
    return updated;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<PaymentTermRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (expectedVersionLock !== undefined && existing.version_lock !== expectedVersionLock) {
      return null;
    }
    const updated: PaymentTermRecord = {
      ...existing,
      statut,
      version_lock: existing.version_lock + 1,
      updated_at: new Date()
    };
    this.rows.set(id, updated);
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

describe("Payment Terms — Pure due-date helper (including fin_de_mois & leap years)", () => {
  it("computes standard calendar day offsets without fin_de_mois", () => {
    expect(calculateDueDate("2026-01-15", 30, false)).toBe("2026-02-14");
    expect(calculateDueDate("2026-01-15", 0, false)).toBe("2026-01-15");
  });

  it("aligns fin_de_mois accurately on non-leap February (28/02/2026)", () => {
    expect(calculateDueDate("2026-01-15", 30, true)).toBe("2026-02-28");
    expect(calculateDueDate("2026-02-01", 0, true)).toBe("2026-02-28");
  });

  it("aligns fin_de_mois accurately on leap February (29/02/2028)", () => {
    expect(calculateDueDate("2028-01-15", 30, true)).toBe("2028-02-29");
    expect(calculateDueDate("2028-02-10", 0, true)).toBe("2028-02-29");
  });

  it("computes multi-tranche schedules with fin_de_mois", () => {
    const schedule = calculatePaymentScheduleDueDates(
      "2028-01-15",
      [
        { pct: 33.33, jours: 30 },
        { pct: 33.33, jours: 60 },
        { pct: 33.34, jours: 90 }
      ],
      true
    );
    expect(schedule).toEqual([
      { pct: 33.33, jours: 30, due_date: "2028-02-29" },
      { pct: 33.33, jours: 60, due_date: "2028-03-31" },
      { pct: 33.34, jours: 90, due_date: "2028-04-30" }
    ]);
  });
});

describe("Payment Terms API (/api/referentials/payment-terms)", () => {
  let app: FastifyInstance;
  let repo: InMemoryPaymentTermsRepository;
  let publisher: InMemoryCommercialEventPublisher;

  beforeEach(() => {
    repo = new InMemoryPaymentTermsRepository();
    publisher = new InMemoryCommercialEventPublisher();
    app = buildApp({
      paymentTermsRepository: repo,
      eventPublisher: publisher
    });
  });

  afterEach(async () => {
    await app.close();
  });

  it("rejects tranches whose sum != 100% or length != nb_echeances with ERR-MOD-001", async () => {
    const badSumRes = await app.inject({
      method: "POST",
      url: "/api/referentials/payment-terms",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "MOD-BAD",
        libelle_fr: "Modalité invalide",
        mode_reglement: "VIREMENT",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 60,
        fin_de_mois: false,
        nb_echeances: 2,
        tranches_json: [
          { pct: 40, jours: 30 },
          { pct: 50, jours: 60 }
        ]
      }
    });
    expect(badSumRes.statusCode).toBe(400);
    expect(badSumRes.json().code).toBe("ERR-MOD-001");

    const badCountRes = await app.inject({
      method: "POST",
      url: "/api/referentials/payment-terms",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "MOD-BAD-COUNT",
        libelle_fr: "Nombre d'échéances incohérent",
        mode_reglement: "VIREMENT",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 60,
        fin_de_mois: false,
        nb_echeances: 3,
        tranches_json: [
          { pct: 50, jours: 30 },
          { pct: 50, jours: 60 }
        ]
      }
    });
    expect(badCountRes.statusCode).toBe(400);
    expect(badCountRes.json().code).toBe("ERR-MOD-001");
  });

  it("accepts exact decimal tranches summing to 100.00% (33.33 + 33.33 + 33.34) and emits Kafka event", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/referentials/payment-terms",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "mod-ech3",
        libelle_fr: "3 tranches fin de mois",
        libelle_ar: "3 أقساط نهاية الشهر",
        mode_reglement: "EFFET_TRAITE",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 90,
        fin_de_mois: true,
        nb_echeances: 3,
        tranches_json: [
          { pct: 33.33, jours: 30 },
          { pct: 33.33, jours: 60 },
          { pct: 33.34, jours: 90 }
        ],
        taux_rs_defaut: 1.5
      }
    });

    expect(createRes.statusCode).toBe(201);
    const body = createRes.json();
    expect(body.code).toBe("MOD-ECH3");
    expect(body.taux_rs_defaut).toBe("1.50");
    expect(body.fin_de_mois).toBe(true);
    expect(body.statut).toBe("ACTIF");

    expect(publisher.events).toHaveLength(1);
    expect(publisher.events[0]?.event_type).toBe("commercial.referential.created");
    expect(publisher.events[0]?.payload).toMatchObject({
      entity_type: "PAYMENT_TERM",
      code: "MOD-ECH3"
    });
  });

  it("enforces case-insensitive code uniqueness per tenant and strict tenant isolation", async () => {
    const first = await app.inject({
      method: "POST",
      url: "/api/referentials/payment-terms",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "mod-vir45",
        libelle_fr: "Virement 45j",
        mode_reglement: "VIREMENT",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 45,
        nb_echeances: 1,
        tranches_json: [{ pct: 100, jours: 45 }]
      }
    });
    expect(first.statusCode).toBe(201);
    const createdId = first.json().id as string;

    // Duplicate in same tenant (different case)
    const dup = await app.inject({
      method: "POST",
      url: "/api/referentials/payment-terms",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "MOD-VIR45",
        libelle_fr: "Doublon",
        mode_reglement: "VIREMENT",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 45,
        nb_echeances: 1,
        tranches_json: [{ pct: 100, jours: 45 }]
      }
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().code).toBe("ERR-MOD-DUPLICATE");

    // Same code allowed in Tenant B
    const tenantBCreate = await app.inject({
      method: "POST",
      url: "/api/referentials/payment-terms",
      headers: tenantHeaders(TENANT_B, USER_B),
      payload: {
        code: "MOD-VIR45",
        libelle_fr: "Virement 45j Tenant B",
        mode_reglement: "VIREMENT",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 45,
        nb_echeances: 1,
        tranches_json: [{ pct: 100, jours: 45 }]
      }
    });
    expect(tenantBCreate.statusCode).toBe(201);

    // Cross-tenant GET & PATCH must return 404
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/referentials/payment-terms/${createdId}`,
      headers: tenantHeaders(TENANT_B, USER_B)
    });
    expect(crossGet.statusCode).toBe(404);

    const crossPatch = await app.inject({
      method: "PATCH",
      url: `/api/referentials/payment-terms/${createdId}`,
      headers: tenantHeaders(TENANT_B, USER_B),
      payload: { libelle_fr: "Piraté" }
    });
    expect(crossPatch.statusCode).toBe(404);
  });

  it("supports logical activation/deactivation and status_changed Kafka event", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/referentials/payment-terms",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "MOD-COMPTANT",
        libelle_fr: "Comptant",
        mode_reglement: "ESPECES",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 0,
        nb_echeances: 1,
        tranches_json: [{ pct: 100, jours: 0 }]
      }
    });
    const id = createRes.json().id as string;

    const statusRes = await app.inject({
      method: "PATCH",
      url: `/api/referentials/payment-terms/${id}/status`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: { statut: "INACTIF", version_lock: 1 }
    });
    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.json().statut).toBe("INACTIF");
    expect(statusRes.json().version_lock).toBe(2);

    const statusEvent = publisher.events.find(
      (e) => e.event_type === "commercial.referential.status_changed"
    );
    expect(statusEvent?.payload).toMatchObject({
      entity_type: "PAYMENT_TERM",
      previous_status: "ACTIF",
      new_status: "INACTIF"
    });
  });
});
