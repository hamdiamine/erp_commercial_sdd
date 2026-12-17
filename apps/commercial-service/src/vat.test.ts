import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type { ActiveStatus } from "./generated/prisma/index.js";
import type {
  CreateVatRepoInput,
  UpdateVatRepoInput,
  VatRateRecord,
  VatRepository
} from "./modules/vat/vat.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

class InMemoryVatRepository implements VatRepository {
  private readonly rows = new Map<string, VatRateRecord>();
  private readonly referencedVatIds = new Set<string>();

  markReferenced(vatId: string): void {
    this.referencedVatIds.add(vatId);
  }

  async findManyByTenant(tenantId: string, statut?: ActiveStatus): Promise<VatRateRecord[]> {
    return Array.from(this.rows.values()).filter(
      (r) => r.tenant_id === tenantId && (!statut || r.statut === statut)
    );
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<VatRateRecord | null> {
    const r = this.rows.get(id);
    if (!r || r.tenant_id !== tenantId) return null;
    return r;
  }

  async findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<VatRateRecord | null> {
    const upper = normalizedCode.toUpperCase();
    for (const r of this.rows.values()) {
      if (r.tenant_id === tenantId && r.code.toUpperCase() === upper && r.id !== excludeId) {
        return r;
      }
    }
    return null;
  }

  async countActiveReferences(_tenantId: string, vatId: string): Promise<number> {
    return this.referencedVatIds.has(vatId) ? 1 : 0;
  }

  async create(tenantId: string, input: CreateVatRepoInput): Promise<VatRateRecord> {
    const now = new Date();
    const record: VatRateRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      code: input.code,
      taux: input.taux,
      libelle: input.libelle,
      libelle_ar: input.libelle_ar,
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
    input: UpdateVatRepoInput
  ): Promise<VatRateRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (
      input.expected_version_lock !== undefined &&
      existing.version_lock !== input.expected_version_lock
    ) {
      return null;
    }
    const updated: VatRateRecord = {
      ...existing,
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.taux !== undefined ? { taux: input.taux } : {}),
      ...(input.libelle !== undefined ? { libelle: input.libelle } : {}),
      ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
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
  ): Promise<VatRateRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (expectedVersionLock !== undefined && existing.version_lock !== expectedVersionLock) {
      return null;
    }
    const updated: VatRateRecord = {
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

describe("VAT Module (Lot 3A — ref_tva)", () => {
  let app: FastifyInstance;
  let repo: InMemoryVatRepository;
  let publisher: InMemoryCommercialEventPublisher;

  beforeEach(async () => {
    repo = new InMemoryVatRepository();
    publisher = new InMemoryCommercialEventPublisher();
    app = buildApp({
      vatRepository: repo,
      eventPublisher: publisher
    });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("supports full CRUD, case-insensitive code uniqueness per tenant, and tenant isolation", async () => {
    const createA = await app.inject({
      method: "POST",
      url: "/api/referentials/vat",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "tva-19",
        taux: "19",
        libelle: "TVA Standard 19 %",
        libelle_ar: "أداء قياسي 19 %"
      }
    });
    expect(createA.statusCode).toBe(201);
    const vatA = createA.json();
    expect(vatA.code).toBe("TVA-19");
    expect(vatA.taux).toBe("19.00");

    // Duplicate case-insensitive in Tenant A -> 409 ERR-TVA-001
    const dupA = await app.inject({
      method: "POST",
      url: "/api/referentials/vat",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "TVA-19",
        taux: "19.00",
        libelle: "Doublon"
      }
    });
    expect(dupA.statusCode).toBe(409);
    expect(dupA.json().code).toBe("ERR-TVA-001");

    // Same code in Tenant B -> allowed (201)
    const createB = await app.inject({
      method: "POST",
      url: "/api/referentials/vat",
      headers: tenantHeaders(TENANT_B, USER_B),
      payload: {
        code: "TVA-19",
        taux: "19.00",
        libelle: "TVA 19 Tenant B"
      }
    });
    expect(createB.statusCode).toBe(201);

    // Cross-tenant read -> 404
    const crossRead = await app.inject({
      method: "GET",
      url: `/api/referentials/vat/${vatA.id}`,
      headers: tenantHeaders(TENANT_B, USER_B)
    });
    expect(crossRead.statusCode).toBe(404);

    // Update VAT rate
    const updateRes = await app.inject({
      method: "PATCH",
      url: `/api/referentials/vat/${vatA.id}`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        libelle: "TVA Standard Tunisie 19 %",
        version_lock: 1
      }
    });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.json().version_lock).toBe(2);

    // Search list
    const listRes = await app.inject({
      method: "GET",
      url: "/api/referentials/vat?q=Tunisie",
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data).toHaveLength(1);
  });

  it("blocks deactivation when referenced by active families and publishes Kafka events", async () => {
    const vat = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/vat",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: {
          code: "TVA-7",
          taux: "7.00",
          libelle: "TVA Réduite 7 %"
        }
      })
    ).json();

    repo.markReferenced(vat.id);

    const blocked = await app.inject({
      method: "PATCH",
      url: `/api/referentials/vat/${vat.id}/status`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: { statut: "INACTIF" }
    });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().code).toBe("ERR-TVA-IN-USE");

    // Unreferenced VAT can be deactivated
    const vat2 = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/vat",
        headers: tenantHeaders(TENANT_A, USER_A),
        payload: {
          code: "TVA-0",
          taux: "0.00",
          libelle: "TVA Exonérée 0 %"
        }
      })
    ).json();

    const deact = await app.inject({
      method: "PATCH",
      url: `/api/referentials/vat/${vat2.id}/status`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: { statut: "INACTIF" }
    });
    expect(deact.statusCode).toBe(200);
    expect(deact.json().statut).toBe("INACTIF");

    const vatEvents = publisher.events.filter(
      (e) => "entity_type" in e.payload && e.payload.entity_type === "VAT_RATE"
    );
    expect(vatEvents.length).toBeGreaterThanOrEqual(3);
  });
});
