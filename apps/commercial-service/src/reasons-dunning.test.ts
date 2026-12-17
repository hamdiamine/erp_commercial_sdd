import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type { ActiveStatus } from "./generated/prisma/index.js";
import type {
  CreateReasonActionRepoInput,
  ListReasonsDunningFilters,
  ReasonActionRecord,
  ReasonsDunningRepository,
  UpdateReasonActionRepoInput
} from "./modules/reasons-dunning/reasons-dunning.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

class InMemoryReasonsDunningRepository implements ReasonsDunningRepository {
  private readonly rows = new Map<string, ReasonActionRecord>();

  async findManyByTenant(
    tenantId: string,
    filters: ListReasonsDunningFilters = {}
  ): Promise<ReasonActionRecord[]> {
    return Array.from(this.rows.values()).filter(
      (r) =>
        r.tenant_id === tenantId &&
        (!filters.categorie_usage || r.categorie_usage === filters.categorie_usage) &&
        (!filters.statut || r.statut === filters.statut)
    );
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<ReasonActionRecord | null> {
    const r = this.rows.get(id);
    if (!r || r.tenant_id !== tenantId) return null;
    return r;
  }

  async findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ReasonActionRecord | null> {
    const upper = normalizedCode.toUpperCase();
    for (const r of this.rows.values()) {
      if (r.tenant_id === tenantId && r.code.toUpperCase() === upper && r.id !== excludeId) {
        return r;
      }
    }
    return null;
  }

  async findActiveAutoByEscalationOrder(
    tenantId: string,
    ordreEscalade: number,
    excludeId?: string
  ): Promise<ReasonActionRecord | null> {
    for (const r of this.rows.values()) {
      if (
        r.tenant_id === tenantId &&
        r.categorie_usage === "ACTION_RECOUVREMENT" &&
        r.mode_declenchement === "AUTOMATIQUE" &&
        r.statut === "ACTIF" &&
        r.ordre_escalade === ordreEscalade &&
        r.id !== excludeId
      ) {
        return r;
      }
    }
    return null;
  }

  async create(tenantId: string, input: CreateReasonActionRepoInput): Promise<ReasonActionRecord> {
    const now = new Date();
    const record: ReasonActionRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      code: input.code,
      categorie_usage: input.categorie_usage,
      libelle_fr: input.libelle_fr,
      libelle_ar: input.libelle_ar,
      mode_declenchement: input.mode_declenchement,
      delai_apres_echeance_j: input.delai_apres_echeance_j,
      ordre_escalade: input.ordre_escalade,
      modele_message_code: input.modele_message_code,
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
    input: UpdateReasonActionRepoInput
  ): Promise<ReasonActionRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (
      input.expected_version_lock !== undefined &&
      existing.version_lock !== input.expected_version_lock
    ) {
      return null;
    }
    const updated: ReasonActionRecord = {
      ...existing,
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.categorie_usage !== undefined ? { categorie_usage: input.categorie_usage } : {}),
      ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
      ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
      ...(input.mode_declenchement !== undefined
        ? { mode_declenchement: input.mode_declenchement }
        : {}),
      ...(input.delai_apres_echeance_j !== undefined
        ? { delai_apres_echeance_j: input.delai_apres_echeance_j }
        : {}),
      ...(input.ordre_escalade !== undefined ? { ordre_escalade: input.ordre_escalade } : {}),
      ...(input.modele_message_code !== undefined
        ? { modele_message_code: input.modele_message_code }
        : {}),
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
  ): Promise<ReasonActionRecord | null> {
    const existing = await this.findByIdAndTenant(tenantId, id);
    if (!existing) return null;
    if (expectedVersionLock !== undefined && existing.version_lock !== expectedVersionLock) {
      return null;
    }
    const updated: ReasonActionRecord = {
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

describe("Reasons & Dunning API (/api/referentials/reasons-dunning)", () => {
  let app: FastifyInstance;
  let repo: InMemoryReasonsDunningRepository;
  let publisher: InMemoryCommercialEventPublisher;

  beforeEach(() => {
    repo = new InMemoryReasonsDunningRepository();
    publisher = new InMemoryCommercialEventPublisher();
    app = buildApp({
      reasonsDunningRepository: repo,
      eventPublisher: publisher
    });
  });

  afterEach(async () => {
    await app.close();
  });

  it("requires delai_apres_echeance_j >= 1 and ordre_escalade >= 1 for AUTOMATIQUE recovery actions", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/referentials/reasons-dunning",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "AREC-INVALID",
        categorie_usage: "ACTION_RECOUVREMENT",
        libelle_fr: "Relance sans délai",
        mode_declenchement: "AUTOMATIQUE"
      }
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("ERR-MOT-INVALID-RECOVERY");
  });

  it("enforces unique ordre_escalade among active AUTOMATIQUE recovery actions per tenant (ERR-MOT-001)", async () => {
    const first = await app.inject({
      method: "POST",
      url: "/api/referentials/reasons-dunning",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "arec-rel1",
        categorie_usage: "ACTION_RECOUVREMENT",
        libelle_fr: "Relance 1",
        mode_declenchement: "AUTOMATIQUE",
        delai_apres_echeance_j: 7,
        ordre_escalade: 1,
        modele_message_code: "TPL-1"
      }
    });
    expect(first.statusCode).toBe(201);
    expect(first.json().code).toBe("AREC-REL1");
    const firstId = first.json().id as string;

    // Duplicate escalation order in Tenant A -> 409 ERR-MOT-001
    const conflict = await app.inject({
      method: "POST",
      url: "/api/referentials/reasons-dunning",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "AREC-REL1-BIS",
        categorie_usage: "ACTION_RECOUVREMENT",
        libelle_fr: "Relance 1 bis",
        mode_declenchement: "AUTOMATIQUE",
        delai_apres_echeance_j: 10,
        ordre_escalade: 1
      }
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().code).toBe("ERR-MOT-001");

    // Same escalation order allowed in Tenant B
    const tenantBRes = await app.inject({
      method: "POST",
      url: "/api/referentials/reasons-dunning",
      headers: tenantHeaders(TENANT_B, USER_B),
      payload: {
        code: "AREC-REL1",
        categorie_usage: "ACTION_RECOUVREMENT",
        libelle_fr: "Relance 1 Tenant B",
        mode_declenchement: "AUTOMATIQUE",
        delai_apres_echeance_j: 7,
        ordre_escalade: 1
      }
    });
    expect(tenantBRes.statusCode).toBe(201);

    // Deactivating AREC-REL1 frees ordre_escalade 1 for another action
    const deact = await app.inject({
      method: "PATCH",
      url: `/api/referentials/reasons-dunning/${firstId}/status`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: { statut: "INACTIF", version_lock: 1 }
    });
    expect(deact.statusCode).toBe(200);

    const replacement = await app.inject({
      method: "POST",
      url: "/api/referentials/reasons-dunning",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "AREC-REL1-NEW",
        categorie_usage: "ACTION_RECOUVREMENT",
        libelle_fr: "Nouvelle Relance 1",
        mode_declenchement: "AUTOMATIQUE",
        delai_apres_echeance_j: 10,
        ordre_escalade: 1
      }
    });
    expect(replacement.statusCode).toBe(201);

    // Re-activating old AREC-REL1 must now fail with ERR-MOT-001
    const reactivateConflict = await app.inject({
      method: "PATCH",
      url: `/api/referentials/reasons-dunning/${firstId}/status`,
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: { statut: "ACTIF", version_lock: 2 }
    });
    expect(reactivateConflict.statusCode).toBe(409);
    expect(reactivateConflict.json().code).toBe("ERR-MOT-001");
  });

  it("enforces case-insensitive code uniqueness, tenant isolation, and category filtering", async () => {
    const r1 = await app.inject({
      method: "POST",
      url: "/api/referentials/reasons-dunning",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "mrcl-err",
        categorie_usage: "MOTIF_RECLAMATION",
        libelle_fr: "Erreur facture"
      }
    });
    expect(r1.statusCode).toBe(201);
    const idA = r1.json().id as string;

    // Duplicate code case-insensitive
    const dup = await app.inject({
      method: "POST",
      url: "/api/referentials/reasons-dunning",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "MRCL-ERR",
        categorie_usage: "MOTIF_REJET",
        libelle_fr: "Autre motif"
      }
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().code).toBe("ERR-MOT-DUPLICATE");

    // Cross-tenant GET -> 404
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/referentials/reasons-dunning/${idA}`,
      headers: tenantHeaders(TENANT_B, USER_B)
    });
    expect(crossGet.statusCode).toBe(404);

    // Filter by categorie_usage
    await app.inject({
      method: "POST",
      url: "/api/referentials/reasons-dunning",
      headers: tenantHeaders(TENANT_A, USER_A),
      payload: {
        code: "MREJ-REM",
        categorie_usage: "MOTIF_REJET",
        libelle_fr: "Remise refusée"
      }
    });

    const filtered = await app.inject({
      method: "GET",
      url: "/api/referentials/reasons-dunning?categorie_usage=MOTIF_REJET",
      headers: tenantHeaders(TENANT_A, USER_A)
    });
    expect(filtered.statusCode).toBe(200);
    expect(filtered.json().data).toHaveLength(1);
    expect(filtered.json().data[0].code).toBe("MREJ-REM");
  });
});
