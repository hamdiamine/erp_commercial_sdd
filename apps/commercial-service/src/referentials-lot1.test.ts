import crypto from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import {
  InMemorySystemParametersRepository,
  InMemoryVocabulariesRepository
} from "./lib/in-memory-repositories.js";

const TENANT_A = crypto.randomUUID();
const TENANT_B = crypto.randomUUID();
const USER_A = crypto.randomUUID();
const USER_B = crypto.randomUUID();

function headersFor(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

describe("commercial-service — Lot 1 (Paramètres Généraux & Vocabulaires)", () => {
  let paramsRepo: InMemorySystemParametersRepository;
  let vocabRepo: InMemoryVocabulariesRepository;
  let eventPublisher: InMemoryCommercialEventPublisher;
  let app: ReturnType<typeof buildApp>;

  let paramStampAId: string;
  let paramCurrencyAId: string;
  let paramStampBId: string;

  let typeMarqueAId: string;
  let typeUniteAId: string;
  let typeMarqueBId: string;

  beforeEach(async () => {
    paramsRepo = new InMemorySystemParametersRepository();
    vocabRepo = new InMemoryVocabulariesRepository();
    eventPublisher = new InMemoryCommercialEventPublisher();

    paramStampAId = crypto.randomUUID();
    paramCurrencyAId = crypto.randomUUID();
    paramStampBId = crypto.randomUUID();

    paramsRepo.seed({
      id: paramStampAId,
      tenant_id: TENANT_A,
      code: "STAMP_DUTY_MILLIMES",
      libelle_fr: "Timbre fiscal (en millimes)",
      libelle_ar: "الطابع الجبائي",
      type_valeur: "DECIMAL_MILLIMES",
      valeur_numerique: "1000.000",
      valeur_string: null,
      modifiable: true,
      description: "Timbre fiscal tunisien",
      version_lock: 1,
      created_by: USER_A,
      updated_by: USER_A
    });

    paramsRepo.seed({
      id: paramCurrencyAId,
      tenant_id: TENANT_A,
      code: "DEFAULT_CURRENCY",
      libelle_fr: "Devise par défaut",
      libelle_ar: "العملة الافتراضية",
      type_valeur: "STRING",
      valeur_numerique: null,
      valeur_string: "TND",
      modifiable: false,
      description: "Verrouillé en V1",
      version_lock: 1,
      created_by: USER_A,
      updated_by: USER_A
    });

    paramsRepo.seed({
      id: paramStampBId,
      tenant_id: TENANT_B,
      code: "STAMP_DUTY_MILLIMES",
      libelle_fr: "Timbre fiscal Tenant B",
      libelle_ar: null,
      type_valeur: "DECIMAL_MILLIMES",
      valeur_numerique: "1000.000",
      valeur_string: null,
      modifiable: true,
      description: null,
      version_lock: 1,
      created_by: USER_B,
      updated_by: USER_B
    });

    typeMarqueAId = crypto.randomUUID();
    typeUniteAId = crypto.randomUUID();
    typeMarqueBId = crypto.randomUUID();

    vocabRepo.seedType({
      id: typeMarqueAId,
      tenant_id: TENANT_A,
      code: "MARQUE",
      libelle_fr: "Marques",
      libelle_ar: "العلامات التجارية",
      is_hierarchical: true,
      is_system: true
    });

    vocabRepo.seedType({
      id: typeUniteAId,
      tenant_id: TENANT_A,
      code: "UNITE_MESURE",
      libelle_fr: "Unités de mesure",
      libelle_ar: "وحدات القياس",
      is_hierarchical: false,
      is_system: true
    });

    vocabRepo.seedType({
      id: typeMarqueBId,
      tenant_id: TENANT_B,
      code: "MARQUE",
      libelle_fr: "Marques Tenant B",
      libelle_ar: null,
      is_hierarchical: true,
      is_system: true
    });

    app = buildApp({
      eventPublisher,
      systemParametersRepository: paramsRepo,
      vocabulariesRepository: vocabRepo
    });
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  // ==========================================================================
  // Paramètres Généraux
  // ==========================================================================
  describe("Paramètres Généraux (/api/referentials/parameters)", () => {
    it("isole strictement les paramètres par tenant_id en lecture et écriture", async () => {
      const listA = await app.inject({
        method: "GET",
        url: "/api/referentials/parameters",
        headers: headersFor(TENANT_A, USER_A)
      });
      expect(listA.statusCode).toBe(200);
      const dataA = listA.json<{ data: Array<{ id: string; tenant_id: string }> }>().data;
      expect(dataA).toHaveLength(2);
      expect(dataA.every((p) => p.tenant_id === TENANT_A)).toBe(true);

      // Tenant A cannot read or patch Tenant B's parameter
      const crossGet = await app.inject({
        method: "GET",
        url: `/api/referentials/parameters/${paramStampBId}`,
        headers: headersFor(TENANT_A, USER_A)
      });
      expect(crossGet.statusCode).toBe(404);

      const crossPatch = await app.inject({
        method: "PATCH",
        url: `/api/referentials/parameters/${paramStampBId}`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { valeur_numerique: "2000.000" }
      });
      expect(crossPatch.statusCode).toBe(404);
    });

    it("filtre par recherche, met à jour une valeur modifiable et publie commercial.referential.updated", async () => {
      const searchRes = await app.inject({
        method: "GET",
        url: "/api/referentials/parameters?search=STAMP",
        headers: headersFor(TENANT_A, USER_A)
      });
      expect(searchRes.statusCode).toBe(200);
      expect(searchRes.json<{ data: Array<{ code: string }> }>().data.map((p) => p.code)).toEqual([
        "STAMP_DUTY_MILLIMES"
      ]);

      const patchRes = await app.inject({
        method: "PATCH",
        url: `/api/referentials/parameters/${paramStampAId}`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { valeur_numerique: "1200.5", version_lock: 1 }
      });
      expect(patchRes.statusCode).toBe(200);
      const updated = patchRes.json<{ valeur_numerique: string; version_lock: number }>();
      expect(updated.valeur_numerique).toBe("1200.500");
      expect(updated.version_lock).toBe(2);

      expect(eventPublisher.events).toHaveLength(1);
      expect(eventPublisher.events[0]?.event_type).toBe("commercial.referential.updated");
      expect(eventPublisher.events[0]?.tenant_id).toBe(TENANT_A);
    });

    it("rejette la modification d'un paramètre non modifiable avec 403 ERR-PARAM-IMMUTABLE", async () => {
      const res = await app.inject({
        method: "PATCH",
        url: `/api/referentials/parameters/${paramCurrencyAId}`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { valeur_string: "EUR" }
      });
      expect(res.statusCode).toBe(403);
      expect(res.json<{ code: string }>().code).toBe("ERR-PARAM-IMMUTABLE");
    });

    it("refuse toute création (POST) ou suppression (DELETE) sur /api/referentials/parameters", async () => {
      const postRes = await app.inject({
        method: "POST",
        url: "/api/referentials/parameters",
        headers: headersFor(TENANT_A, USER_A),
        payload: { code: "HACK", libelle_fr: "Hack", type_valeur: "STRING", valeur_string: "X" }
      });
      expect([404, 405]).toContain(postRes.statusCode);

      const deleteRes = await app.inject({
        method: "DELETE",
        url: `/api/referentials/parameters/${paramStampAId}`,
        headers: headersFor(TENANT_A, USER_A)
      });
      expect([404, 405]).toContain(deleteRes.statusCode);
    });
  });

  // ==========================================================================
  // Vocabulaires & Types de Vocabulaires
  // ==========================================================================
  describe("Vocabulaires (/api/referentials/vocabularies)", () => {
    it("garantit l'unicité insensible à la casse du code par tenant et l'indépendance inter-tenants", async () => {
      const create1 = await app.inject({
        method: "POST",
        url: "/api/referentials/vocabularies",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          type_vocabulaire_id: typeMarqueAId,
          code: "cat-elec",
          libelle_fr: "Électronique",
          tenant_id: TENANT_B // must be ignored in favor of x-tenant-id
        }
      });
      expect(create1.statusCode).toBe(201);
      const created1 = create1.json<{ code: string; tenant_id: string }>();
      expect(created1.code).toBe("CAT-ELEC");
      expect(created1.tenant_id).toBe(TENANT_A);

      // Duplicate case-insensitive in Tenant A -> 409
      const dupA = await app.inject({
        method: "POST",
        url: "/api/referentials/vocabularies",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          type_vocabulaire_id: typeMarqueAId,
          code: "CAT-Elec",
          libelle_fr: "Doublon"
        }
      });
      expect(dupA.statusCode).toBe(409);
      expect(dupA.json<{ code: string }>().code).toBe("ERR-VOC-DUPLICATE");

      // Same code in Tenant B -> 201 allowed
      const createB = await app.inject({
        method: "POST",
        url: "/api/referentials/vocabularies",
        headers: headersFor(TENANT_B, USER_B),
        payload: {
          type_vocabulaire_id: typeMarqueBId,
          code: "CAT-ELEC",
          libelle_fr: "Électronique B"
        }
      });
      expect(createB.statusCode).toBe(201);
    });

    it("associe des fils inter-types sur plusieurs niveaux, dissocie sans supprimer, rejette cycles/doublons et isole par tenant_id", async () => {
      // Seed a second & third type in Tenant A for cross-type multi-level hierarchy
      const typeModeleAId = crypto.randomUUID();
      const typeDetailAId = crypto.randomUUID();
      vocabRepo.seedType({
        id: typeModeleAId,
        tenant_id: TENANT_A,
        code: "MODELE",
        libelle_fr: "Modèles",
        libelle_ar: "الموديلات",
        is_hierarchical: true,
        is_system: true
      });
      vocabRepo.seedType({
        id: typeDetailAId,
        tenant_id: TENANT_A,
        code: "GAMME",
        libelle_fr: "Gammes",
        libelle_ar: null,
        is_hierarchical: true,
        is_system: false
      });

      // 1. Independent creation per VocabularyType (no parent_id)
      const createVocab = async (
        tenantId: string,
        userId: string,
        typeId: string,
        code: string,
        libelleFr: string
      ) => {
        const res = await app.inject({
          method: "POST",
          url: "/api/referentials/vocabularies",
          headers: headersFor(tenantId, userId),
          payload: {
            type_vocabulaire_id: typeId,
            code,
            libelle_fr: libelleFr
          }
        });
        expect(res.statusCode).toBe(201);
        return res.json<{ id: string; code: string; children_count: number }>();
      };

      const level1 = await createVocab(TENANT_A, USER_A, typeMarqueAId, "CAT1", "Catégorie 1");
      const level2a = await createVocab(TENANT_A, USER_A, typeModeleAId, "CAT11", "Sous-Cat 1.1");
      const level2b = await createVocab(TENANT_A, USER_A, typeModeleAId, "CAT12", "Sous-Cat 1.2");
      const level3 = await createVocab(TENANT_A, USER_A, typeDetailAId, "CAT111", "Niveau 3");
      const tenantBVocab = await createVocab(
        TENANT_B,
        USER_B,
        typeMarqueBId,
        "VOC-B-1",
        "Vocabulaire B"
      );

      // 2. Associate cross-type children (level1 -> level2a, level2b)
      const linkL1 = await app.inject({
        method: "POST",
        url: `/api/referentials/vocabularies/${level1.id}/children`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { childIds: [level2a.id, level2b.id] }
      });
      expect(linkL1.statusCode).toBe(201);
      const l1Children = linkL1.json<{
        data: Array<{ id: string; code: string; type_vocabulaire: { code: string } }>;
      }>().data;
      expect(l1Children.map((c) => c.code)).toEqual(["CAT11", "CAT12"]);
      expect(l1Children[0]?.type_vocabulaire.code).toBe("MODELE");

      // Kafka linked event published
      expect(
        eventPublisher.events.some(
          (e) => e.event_type === "commercial.referential.vocabulary_children_linked"
        )
      ).toBe(true);

      // 3. Multi-level recursive association (level2a -> level3)
      const linkL2 = await app.inject({
        method: "POST",
        url: `/api/referentials/vocabularies/${level2a.id}/children`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { childIds: [level3.id] }
      });
      expect(linkL2.statusCode).toBe(201);

      // GET children of level1 shows level2a with children_count === 1
      const getL1Children = await app.inject({
        method: "GET",
        url: `/api/referentials/vocabularies/${level1.id}/children`,
        headers: headersFor(TENANT_A, USER_A)
      });
      expect(getL1Children.statusCode).toBe(200);
      const l1Fetched = getL1Children.json<{
        data: Array<{ id: string; children_count: number }>;
      }>().data;
      expect(l1Fetched.find((c) => c.id === level2a.id)?.children_count).toBe(1);

      // 4. Reject self-reference (level1 -> level1) -> 400 ERR-VOC-CYCLE
      const selfRef = await app.inject({
        method: "POST",
        url: `/api/referentials/vocabularies/${level1.id}/children`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { childIds: [level1.id] }
      });
      expect(selfRef.statusCode).toBe(400);
      expect(selfRef.json<{ code: string }>().code).toBe("ERR-VOC-CYCLE");

      // 5. Reject indirect multi-level cycle (level1 -> level2a -> level3, trying level3 -> level1)
      const indirectCycle = await app.inject({
        method: "POST",
        url: `/api/referentials/vocabularies/${level3.id}/children`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { childIds: [level1.id] }
      });
      expect(indirectCycle.statusCode).toBe(400);
      expect(indirectCycle.json<{ code: string }>().code).toBe("ERR-VOC-CYCLE");

      // 6. Reject duplicate link (level1 -> level2a again) -> 409 ERR-VOC-LINK-DUPLICATE
      const dupLink = await app.inject({
        method: "POST",
        url: `/api/referentials/vocabularies/${level1.id}/children`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { childIds: [level2a.id] }
      });
      expect(dupLink.statusCode).toBe(409);
      expect(dupLink.json<{ code: string }>().code).toBe("ERR-VOC-LINK-DUPLICATE");

      // 7. Cross-tenant isolation on GET / POST / DELETE children -> 404
      const crossLink = await app.inject({
        method: "POST",
        url: `/api/referentials/vocabularies/${level1.id}/children`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { childIds: [tenantBVocab.id] }
      });
      expect(crossLink.statusCode).toBe(404);

      const crossGetChildren = await app.inject({
        method: "GET",
        url: `/api/referentials/vocabularies/${tenantBVocab.id}/children`,
        headers: headersFor(TENANT_A, USER_A)
      });
      expect(crossGetChildren.statusCode).toBe(404);

      const crossDelete = await app.inject({
        method: "DELETE",
        url: `/api/referentials/vocabularies/${level1.id}/children/${level2b.id}`,
        headers: headersFor(TENANT_B, USER_B)
      });
      expect(crossDelete.statusCode).toBe(404);

      // 8. Non-destructive dissociation (DELETE removes only link; level2b still exists)
      const unlinkRes = await app.inject({
        method: "DELETE",
        url: `/api/referentials/vocabularies/${level1.id}/children/${level2b.id}`,
        headers: headersFor(TENANT_A, USER_A)
      });
      expect(unlinkRes.statusCode).toBe(204);
      expect(
        eventPublisher.events.some(
          (e) => e.event_type === "commercial.referential.vocabulary_child_unlinked"
        )
      ).toBe(true);

      const childStillExists = await app.inject({
        method: "GET",
        url: `/api/referentials/vocabularies/${level2b.id}`,
        headers: headersFor(TENANT_A, USER_A)
      });
      expect(childStillExists.statusCode).toBe(200);
      expect(childStillExists.json<{ code: string }>().code).toBe("CAT12");

      // 9. Block deactivating parent while active child (level2a) is still linked -> 409
      const blockDeactivate = await app.inject({
        method: "PATCH",
        url: `/api/referentials/vocabularies/${level1.id}/status`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { statut: "INACTIF" }
      });
      expect(blockDeactivate.statusCode).toBe(409);
      expect(blockDeactivate.json<{ code: string }>().code).toBe("ERR-VOC-HAS-ACTIVE-CHILDREN");

      // Dissociate level2a, then deactivating level1 succeeds
      const unlinkL2a = await app.inject({
        method: "DELETE",
        url: `/api/referentials/vocabularies/${level1.id}/children/${level2a.id}`,
        headers: headersFor(TENANT_A, USER_A)
      });
      expect(unlinkL2a.statusCode).toBe(204);

      const deactivateL1 = await app.inject({
        method: "PATCH",
        url: `/api/referentials/vocabularies/${level1.id}/status`,
        headers: headersFor(TENANT_A, USER_A),
        payload: { statut: "INACTIF" }
      });
      expect(deactivateL1.statusCode).toBe(200);
      expect(deactivateL1.json<{ statut: string }>().statut).toBe("INACTIF");
    });
  });
});
