import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import type { ActiveStatus } from "./generated/prisma/index.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type {
  CreateSectorInput,
  EntityTypeVocabularyRecord,
  ListSectorsFilter,
  SectorZoneRecord,
  SectorsRepository,
  UpdateSectorInput
} from "./modules/sectors/sectors.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const TYPE_DC_A = "30000000-0000-4000-8000-000000000001";
const TYPE_DR_A = "30000000-0000-4000-8000-000000000002";
const TYPE_GOV_A = "30000000-0000-4000-8000-000000000003";
const TYPE_ZONE_A = "30000000-0000-4000-8000-000000000004";
const TYPE_SECTEUR_A = "30000000-0000-4000-8000-000000000005";
const TYPE_INACTIVE_A = "30000000-0000-4000-8000-000000000006";
const VOCAB_MARQUE_A = "30000000-0000-4000-8000-000000000099";
const TYPE_DR_B = "40000000-0000-4000-8000-000000000002";

class InMemorySectorsRepository implements SectorsRepository {
  private readonly items: SectorZoneRecord[] = [];
  private readonly vocabularies = new Map<string, { tenantId: string; record: EntityTypeVocabularyRecord }>();
  private readonly externalReferences = new Set<string>();

  constructor() {
    this.seedVocab(TENANT_A, {
      id: TYPE_DC_A,
      code: "DIRECTION_CENTRALE",
      libelle_fr: "Direction Centrale",
      libelle_ar: "الإدارة المركزية",
      statut: "ACTIF",
      vocabulary_type_code: "TYPE_ENTITE"
    });
    this.seedVocab(TENANT_A, {
      id: TYPE_DR_A,
      code: "DIRECTION_REGIONALE",
      libelle_fr: "Direction Régionale",
      libelle_ar: "الإدارة الجهوية",
      statut: "ACTIF",
      vocabulary_type_code: "TYPE_ENTITE"
    });
    this.seedVocab(TENANT_A, {
      id: TYPE_GOV_A,
      code: "GOUVERNORAT",
      libelle_fr: "Gouvernorat",
      libelle_ar: "ولاية",
      statut: "ACTIF",
      vocabulary_type_code: "TYPE_ENTITE"
    });
    this.seedVocab(TENANT_A, {
      id: TYPE_ZONE_A,
      code: "ZONE",
      libelle_fr: "Zone",
      libelle_ar: "منطقة",
      statut: "ACTIF",
      vocabulary_type_code: "TYPE_ENTITE"
    });
    this.seedVocab(TENANT_A, {
      id: TYPE_SECTEUR_A,
      code: "SECTEUR",
      libelle_fr: "Secteur",
      libelle_ar: "قطاع",
      statut: "ACTIF",
      vocabulary_type_code: "TYPE_ENTITE"
    });
    this.seedVocab(TENANT_A, {
      id: TYPE_INACTIVE_A,
      code: "ANCIEN_TYPE",
      libelle_fr: "Ancien Type",
      libelle_ar: null,
      statut: "INACTIF",
      vocabulary_type_code: "TYPE_ENTITE"
    });
    this.seedVocab(TENANT_A, {
      id: VOCAB_MARQUE_A,
      code: "MRQ-01",
      libelle_fr: "Marque Alpha",
      libelle_ar: null,
      statut: "ACTIF",
      vocabulary_type_code: "MARQUE"
    });
    this.seedVocab(TENANT_B, {
      id: TYPE_DR_B,
      code: "DIRECTION_REGIONALE",
      libelle_fr: "Direction Régionale",
      libelle_ar: "الإدارة الجهوية",
      statut: "ACTIF",
      vocabulary_type_code: "TYPE_ENTITE"
    });
  }

  private seedVocab(tenantId: string, record: EntityTypeVocabularyRecord): void {
    this.vocabularies.set(record.id, { tenantId, record });
  }

  markExternallyReferenced(sectorId: string): void {
    this.externalReferences.add(sectorId);
  }

  private enrich(row: SectorZoneRecord): SectorZoneRecord {
    const childrenCount = this.items.filter(
      (item) => item.tenant_id === row.tenant_id && item.parent_id === row.id
    ).length;
    return {
      ...row,
      children_count: childrenCount,
      is_referenced: childrenCount > 0 || this.externalReferences.has(row.id)
    };
  }

  async findEntityTypeVocabulary(
    tenantId: string,
    vocabularyId: string
  ): Promise<EntityTypeVocabularyRecord | null> {
    const entry = this.vocabularies.get(vocabularyId);
    if (!entry || entry.tenantId !== tenantId) {
      return null;
    }
    return entry.record;
  }

  async findManyByTenant(
    tenantId: string,
    filter: ListSectorsFilter = {}
  ): Promise<SectorZoneRecord[]> {
    return this.items
      .filter((item) => {
        if (item.tenant_id !== tenantId) return false;
        if (filter.type_entite_id && item.type_entite_id !== filter.type_entite_id) return false;
        if (filter.statut && item.statut !== filter.statut) return false;
        if (filter.ancestor_path && !item.path.startsWith(filter.ancestor_path)) return false;
        if (filter.search) {
          const q = filter.search.toLowerCase();
          const hit =
            item.code.toLowerCase().includes(q) ||
            item.libelle_fr.toLowerCase().includes(q) ||
            (item.libelle_ar ?? "").toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((row) => this.enrich(row));
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<SectorZoneRecord | null> {
    const found = this.items.find((item) => item.tenant_id === tenantId && item.id === id);
    return found ? this.enrich(found) : null;
  }

  async findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<SectorZoneRecord | null> {
    const found = this.items.find(
      (item) =>
        item.tenant_id === tenantId &&
        item.code.toLowerCase() === normalizedCode.toLowerCase() &&
        item.id !== excludeId
    );
    return found ? this.enrich(found) : null;
  }

  async isReferenced(tenantId: string, id: string): Promise<boolean> {
    const hasChild = this.items.some(
      (item) => item.tenant_id === tenantId && item.parent_id === id
    );
    return hasChild || this.externalReferences.has(id);
  }

  async create(tenantId: string, input: CreateSectorInput): Promise<SectorZoneRecord> {
    const vocabEntry = this.vocabularies.get(input.type_entite_id);
    if (!vocabEntry || vocabEntry.tenantId !== tenantId) {
      throw new Error("Foreign key violation: type_entite_id");
    }

    const now = new Date();
    const record: SectorZoneRecord = {
      id: input.id,
      tenant_id: tenantId,
      code: input.code,
      libelle_fr: input.libelle_fr,
      libelle_ar: input.libelle_ar,
      type_entite_id: input.type_entite_id,
      type_entite: {
        id: vocabEntry.record.id,
        code: vocabEntry.record.code,
        libelle_fr: vocabEntry.record.libelle_fr,
        libelle_ar: vocabEntry.record.libelle_ar
      },
      parent_id: input.parent_id,
      path: input.path,
      responsable_user_id: input.responsable_user_id,
      statut: "ACTIF",
      description: input.description,
      children_count: 0,
      is_referenced: false,
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.items.push(record);
    return this.enrich(record);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateSectorInput
  ): Promise<SectorZoneRecord | null> {
    const idx = this.items.findIndex((item) => item.tenant_id === tenantId && item.id === id);
    if (idx === -1) return null;

    const current = this.items[idx]!;
    if (
      input.expected_version_lock !== undefined &&
      current.version_lock !== input.expected_version_lock
    ) {
      return null;
    }

    let nextTypeSummary = current.type_entite;
    if (input.type_entite_id !== undefined) {
      const vocabEntry = this.vocabularies.get(input.type_entite_id);
      if (!vocabEntry || vocabEntry.tenantId !== tenantId) {
        throw new Error("Foreign key violation: type_entite_id");
      }
      nextTypeSummary = {
        id: vocabEntry.record.id,
        code: vocabEntry.record.code,
        libelle_fr: vocabEntry.record.libelle_fr,
        libelle_ar: vocabEntry.record.libelle_ar
      };
    }

    const updated: SectorZoneRecord = {
      ...current,
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
      ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
      ...(input.type_entite_id !== undefined
        ? { type_entite_id: input.type_entite_id, type_entite: nextTypeSummary }
        : {}),
      ...(input.parent_id !== undefined ? { parent_id: input.parent_id } : {}),
      ...(input.path_update !== undefined ? { path: input.path_update.new_path } : {}),
      ...(input.responsable_user_id !== undefined
        ? { responsable_user_id: input.responsable_user_id }
        : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      version_lock: current.version_lock + 1,
      updated_at: new Date()
    };
    this.items[idx] = updated;

    // Atomically rewrite descendant paths when moved
    if (input.path_update && input.path_update.old_path !== input.path_update.new_path) {
      const { old_path: oldPath, new_path: newPath } = input.path_update;
      for (let i = 0; i < this.items.length; i += 1) {
        const candidate = this.items[i]!;
        if (
          candidate.tenant_id === tenantId &&
          candidate.id !== id &&
          candidate.path.startsWith(oldPath)
        ) {
          this.items[i] = {
            ...candidate,
            path: `${newPath}${candidate.path.slice(oldPath.length)}`,
            updated_at: new Date()
          };
        }
      }
    }

    return this.enrich(updated);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<SectorZoneRecord | null> {
    const idx = this.items.findIndex((item) => item.tenant_id === tenantId && item.id === id);
    if (idx === -1) return null;

    const current = this.items[idx]!;
    if (expectedVersionLock !== undefined && current.version_lock !== expectedVersionLock) {
      return null;
    }

    const updated: SectorZoneRecord = {
      ...current,
      statut,
      version_lock: current.version_lock + 1,
      updated_at: new Date()
    };
    this.items[idx] = updated;
    return this.enrich(updated);
  }
}

function headersFor(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId
  };
}

describe("Referentials Lot 2 — Sectors, Zones & Regional Directions (TYPE_ENTITE + materialized path)", () => {
  let app: FastifyInstance;
  let sectorsRepo: InMemorySectorsRepository;
  let publisher: InMemoryCommercialEventPublisher;

  const setup = () => {
    sectorsRepo = new InMemorySectorsRepository();
    publisher = new InMemoryCommercialEventPublisher();
    app = buildApp({
      sectorsRepository: sectorsRepo,
      eventPublisher: publisher
    });
  };

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it("enforces strict tenant isolation and validates type_entite_id against TYPE_ENTITE", async () => {
    setup();

    // Valid creation in Tenant A with TYPE_ENTITE vocabulary
    const createdA = await app.inject({
      method: "POST",
      url: "/api/referentials/sectors",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "gov-tun",
        libelle_fr: "Gouvernorat de Tunis",
        libelle_ar: "ولاية تونس",
        type_entite_id: TYPE_GOV_A
      }
    });
    expect(createdA.statusCode).toBe(201);
    const bodyA = createdA.json();
    expect(bodyA.code).toBe("GOV-TUN");
    expect(bodyA.type_entite_id).toBe(TYPE_GOV_A);
    expect(bodyA.type_entite.code).toBe("GOUVERNORAT");
    expect(bodyA.path).toBe(`/${bodyA.id}/`);

    // Reject vocabulary belonging to another TypeVocabulaire (MARQUE)
    const wrongTypeRes = await app.inject({
      method: "POST",
      url: "/api/referentials/sectors",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "BAD-TYPE",
        libelle_fr: "Entité invalide",
        type_entite_id: VOCAB_MARQUE_A
      }
    });
    expect(wrongTypeRes.statusCode).toBe(400);
    expect(wrongTypeRes.json().code).toBe("ERR-SEC-INVALID-TYPE");

    // Reject inactive TYPE_ENTITE vocabulary
    const inactiveTypeRes = await app.inject({
      method: "POST",
      url: "/api/referentials/sectors",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "BAD-INACT",
        libelle_fr: "Entité type inactif",
        type_entite_id: TYPE_INACTIVE_A
      }
    });
    expect(inactiveTypeRes.statusCode).toBe(400);
    expect(inactiveTypeRes.json().code).toBe("ERR-SEC-INVALID-TYPE");

    // Reject cross-tenant type_entite_id without existence leak
    const crossTenantTypeRes = await app.inject({
      method: "POST",
      url: "/api/referentials/sectors",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "BAD-XTEN",
        libelle_fr: "Entité cross-tenant",
        type_entite_id: TYPE_DR_B
      }
    });
    expect(crossTenantTypeRes.statusCode).toBe(404);

    // Tenant B cannot see or patch Tenant A's sector
    const listB = await app.inject({
      method: "GET",
      url: "/api/referentials/sectors",
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(listB.statusCode).toBe(200);
    expect(listB.json().data).toEqual([]);

    const patchCross = await app.inject({
      method: "PATCH",
      url: `/api/referentials/sectors/${bodyA.id}`,
      headers: headersFor(TENANT_B, USER_B),
      payload: { libelle_fr: "Piraté" }
    });
    expect(patchCross.statusCode).toBe(404);
  });

  it("enforces case-insensitive code uniqueness per tenant and allows same code in another tenant", async () => {
    setup();

    const first = await app.inject({
      method: "POST",
      url: "/api/referentials/sectors",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "dr-tun",
        libelle_fr: "Direction Régionale Tunis",
        type_entite_id: TYPE_DR_A
      }
    });
    expect(first.statusCode).toBe(201);
    expect(first.json().code).toBe("DR-TUN");

    const dup = await app.inject({
      method: "POST",
      url: "/api/referentials/sectors",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "DR-tun",
        libelle_fr: "Doublon Tunis",
        type_entite_id: TYPE_DR_A
      }
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().code).toBe("ERR-SEC-001");

    const tenantBSameCode = await app.inject({
      method: "POST",
      url: "/api/referentials/sectors",
      headers: headersFor(TENANT_B, USER_B),
      payload: {
        code: "DR-TUN",
        libelle_fr: "Direction Régionale Tunis (B)",
        type_entite_id: TYPE_DR_B
      }
    });
    expect(tenantBSameCode.statusCode).toBe(201);
  });

  it("computes materialized path on create, keeps path stable on code rename, and recalculates entire subtree atomically on move", async () => {
    setup();

    const dc = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/sectors",
        headers: headersFor(TENANT_A, USER_A),
        payload: { code: "DC-00", libelle_fr: "Direction Centrale", type_entite_id: TYPE_DC_A }
      })
    ).json();

    const drNord = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/sectors",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          code: "DR-NORD",
          libelle_fr: "Direction Régionale Nord",
          type_entite_id: TYPE_DR_A,
          parent_id: dc.id
        }
      })
    ).json();

    const drSud = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/sectors",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          code: "DR-SUD",
          libelle_fr: "Direction Régionale Sud",
          type_entite_id: TYPE_DR_A,
          parent_id: dc.id
        }
      })
    ).json();

    const govTunis = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/sectors",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          code: "GOV-TUN",
          libelle_fr: "Gouvernorat de Tunis",
          type_entite_id: TYPE_GOV_A,
          parent_id: drNord.id
        }
      })
    ).json();

    const secCentre = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/sectors",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          code: "SEC-CENTRE",
          libelle_fr: "Secteur Centre",
          type_entite_id: TYPE_SECTEUR_A,
          parent_id: govTunis.id
        }
      })
    ).json();

    expect(dc.path).toBe(`/${dc.id}/`);
    expect(drNord.path).toBe(`/${dc.id}/${drNord.id}/`);
    expect(govTunis.path).toBe(`/${dc.id}/${drNord.id}/${govTunis.id}/`);
    expect(secCentre.path).toBe(`/${dc.id}/${drNord.id}/${govTunis.id}/${secCentre.id}/`);

    // Rename code on unreferenced leaf -> path must remain identical (UUID-based)
    const renamed = await app.inject({
      method: "PATCH",
      url: `/api/referentials/sectors/${secCentre.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { code: "SEC-CENTRE-V2" }
    });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json().code).toBe("SEC-CENTRE-V2");
    expect(renamed.json().path).toBe(`/${dc.id}/${drNord.id}/${govTunis.id}/${secCentre.id}/`);

    // Move GOV-TUN (with descendant SEC-CENTRE-V2) under DR-SUD -> entire subtree path recalculated atomically
    const moved = await app.inject({
      method: "PATCH",
      url: `/api/referentials/sectors/${govTunis.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { parent_id: drSud.id }
    });
    expect(moved.statusCode).toBe(200);
    expect(moved.json().path).toBe(`/${dc.id}/${drSud.id}/${govTunis.id}/`);

    const descendantAfterMove = (
      await app.inject({
        method: "GET",
        url: `/api/referentials/sectors/${secCentre.id}`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();
    expect(descendantAfterMove.path).toBe(`/${dc.id}/${drSud.id}/${govTunis.id}/${secCentre.id}/`);

    // Filter by ancestorId using materialized path
    const underDrSud = await app.inject({
      method: "GET",
      url: `/api/referentials/sectors?ancestorId=${drSud.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(underDrSud.statusCode).toBe(200);
    const underCodes = underDrSud.json().data.map((s: { code: string }) => s.code);
    expect(underCodes).toEqual(["DR-SUD", "GOV-TUN", "SEC-CENTRE-V2"]);
  });

  it("rejects self-parent and multi-level cycles (ERR-SEC-002), enforces code immutability and logical status toggle", async () => {
    setup();

    const dc = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/sectors",
        headers: headersFor(TENANT_A, USER_A),
        payload: { code: "DC-NAT", libelle_fr: "Direction Centrale", type_entite_id: TYPE_DC_A }
      })
    ).json();

    const dr = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/sectors",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          code: "DR-NORD",
          libelle_fr: "Direction Nord",
          type_entite_id: TYPE_DR_A,
          parent_id: dc.id
        }
      })
    ).json();

    const zn = (
      await app.inject({
        method: "POST",
        url: "/api/referentials/sectors",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          code: "ZN-TUN",
          libelle_fr: "Zone Tunis",
          type_entite_id: TYPE_ZONE_A,
          parent_id: dr.id
        }
      })
    ).json();

    // Self-parent rejected
    const selfCycle = await app.inject({
      method: "PATCH",
      url: `/api/referentials/sectors/${dr.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { parent_id: dr.id }
    });
    expect(selfCycle.statusCode).toBe(400);
    expect(selfCycle.json().code).toBe("ERR-SEC-002");

    // Multi-level cycle (DC-NAT -> ZN-TUN) rejected via path check
    const deepCycle = await app.inject({
      method: "PATCH",
      url: `/api/referentials/sectors/${dc.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { parent_id: zn.id }
    });
    expect(deepCycle.statusCode).toBe(400);
    expect(deepCycle.json().code).toBe("ERR-SEC-002");

    // Immutability of code when referenced
    sectorsRepo.markExternallyReferenced(zn.id);
    const renameReferenced = await app.inject({
      method: "PATCH",
      url: `/api/referentials/sectors/${zn.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { code: "ZN-NEW" }
    });
    expect(renameReferenced.statusCode).toBe(409);
    expect(renameReferenced.json().code).toBe("ERR-SEC-CODE-IMMUTABLE");

    // Logical deactivation + Kafka event
    const statusRes = await app.inject({
      method: "PATCH",
      url: `/api/referentials/sectors/${dr.id}/status`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { statut: "INACTIF" }
    });
    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.json().statut).toBe("INACTIF");

    const eventTypes = publisher.events.map((e) => e.event_type);
    expect(eventTypes).toContain("commercial.referential.created");
    expect(eventTypes).toContain("commercial.referential.status_changed");
  });
});
