import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PrismaClient,
  type GeneralParameterValueType
} from "../src/generated/prisma/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface VocabularyTypeSeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  is_hierarchical: boolean;
  is_system: boolean;
}

export interface GeneralParameterSeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_valeur: GeneralParameterValueType;
  valeur_numerique: string | null;
  valeur_string: string | null;
  modifiable: boolean;
  description: string | null;
}

export function loadVocabularyTypeReferenceData(): VocabularyTypeSeedRecord[] {
  const filePath = path.join(__dirname, "seeds", "vocabulary-types.reference.json");
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as VocabularyTypeSeedRecord[];
}

export function loadGeneralParameterReferenceData(): GeneralParameterSeedRecord[] {
  const filePath = path.join(__dirname, "seeds", "general-parameters.reference.json");
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as GeneralParameterSeedRecord[];
}

export interface DemoVocabularySeedRecord {
  type_code: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  ordre_affichage: number;
}

const DEFAULT_ENTITY_TYPE_VOCABULARIES: readonly DemoVocabularySeedRecord[] = [
  {
    type_code: "TYPE_ENTITE",
    code: "DIRECTION_CENTRALE",
    libelle_fr: "Direction Centrale",
    libelle_ar: "الإدارة المركزية",
    ordre_affichage: 1
  },
  {
    type_code: "TYPE_ENTITE",
    code: "DIRECTION_REGIONALE",
    libelle_fr: "Direction Régionale",
    libelle_ar: "الإدارة الجهوية",
    ordre_affichage: 2
  },
  {
    type_code: "TYPE_ENTITE",
    code: "GOUVERNORAT",
    libelle_fr: "Gouvernorat",
    libelle_ar: "ولاية",
    ordre_affichage: 3
  },
  {
    type_code: "TYPE_ENTITE",
    code: "ZONE",
    libelle_fr: "Zone",
    libelle_ar: "منطقة",
    ordre_affichage: 4
  },
  {
    type_code: "TYPE_ENTITE",
    code: "SECTEUR",
    libelle_fr: "Secteur",
    libelle_ar: "قطاع",
    ordre_affichage: 5
  }
];

const DEMO_VOCABULARIES: readonly DemoVocabularySeedRecord[] = [
  ...DEFAULT_ENTITY_TYPE_VOCABULARIES,
  { type_code: "MARQUE", code: "MRQ-01", libelle_fr: "Marque Alpha", libelle_ar: "علامة ألفا", ordre_affichage: 1 },
  { type_code: "MARQUE", code: "MRQ-02", libelle_fr: "Marque Beta", libelle_ar: "علامة بيتا", ordre_affichage: 2 },
  { type_code: "MODELE", code: "MOD-01", libelle_fr: "Modèle Standard", libelle_ar: "موديل قياسي", ordre_affichage: 1 },
  { type_code: "MODELE", code: "MOD-02", libelle_fr: "Modèle Pro", libelle_ar: "موديل احترافي", ordre_affichage: 2 },
  { type_code: "CATEGORIE_ARTICLE", code: "ART-CAT-01", libelle_fr: "Services Conseil", libelle_ar: "خدمات استشارية", ordre_affichage: 1 },
  { type_code: "CATEGORIE_ARTICLE", code: "ART-CAT-02", libelle_fr: "Équipements IT", libelle_ar: "معدات إعلامية", ordre_affichage: 2 }
];

export interface DemoSectorSeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_entite_code: string;
  parent_code: string | null;
  description: string | null;
}

const DEMO_SECTORS: readonly DemoSectorSeedRecord[] = [
  {
    code: "DC-00",
    libelle_fr: "Direction Centrale",
    libelle_ar: "الإدارة المركزية",
    type_entite_code: "DIRECTION_CENTRALE",
    parent_code: null,
    description: "Siège national et coordination commerciale"
  },
  {
    code: "DR-TUN",
    libelle_fr: "Direction Régionale Tunis",
    libelle_ar: "الإدارة الجهوية تونس",
    type_entite_code: "DIRECTION_REGIONALE",
    parent_code: "DC-00",
    description: "Direction régionale couvrant le Grand Tunis"
  },
  {
    code: "GOV-TUN",
    libelle_fr: "Gouvernorat de Tunis",
    libelle_ar: "ولاية تونس",
    type_entite_code: "GOUVERNORAT",
    parent_code: "DR-TUN",
    description: "Gouvernorat de Tunis"
  },
  {
    code: "SEC-TUN-01",
    libelle_fr: "Secteur Grand Tunis",
    libelle_ar: "قطاع تونس الكبرى",
    type_entite_code: "SECTEUR",
    parent_code: "GOV-TUN",
    description: "Secteur commercial Grand Tunis"
  },
  {
    code: "DR-SFAX",
    libelle_fr: "Direction Régionale Sfax",
    libelle_ar: "الإدارة الجهوية صفاقس",
    type_entite_code: "DIRECTION_REGIONALE",
    parent_code: "DC-00",
    description: "Direction régionale Sud-Est"
  }
];

export async function seedTenantReferentials(
  prisma: PrismaClient,
  tenantId: string,
  actorUserId: string
): Promise<{
  vocabularyTypesCount: number;
  demoVocabulariesCount: number;
  parametersCount: number;
  demoSectorsCount: number;
}> {
  const vocabularyTypes = loadVocabularyTypeReferenceData();
  const generalParameters = loadGeneralParameterReferenceData();

  await prisma.$transaction(async (tx) => {
    const typeIdByCode = new Map<string, string>();

    for (const vt of vocabularyTypes) {
      const normalizedCode = vt.code.trim().toUpperCase();
      const upsertedType = await tx.vocabularyType.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {
          libelle_fr: vt.libelle_fr,
          libelle_ar: vt.libelle_ar,
          is_hierarchical: vt.is_hierarchical,
          is_system: vt.is_system,
          updated_by: actorUserId
        },
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: vt.libelle_fr,
          libelle_ar: vt.libelle_ar,
          is_hierarchical: vt.is_hierarchical,
          is_system: vt.is_system,
          created_by: actorUserId,
          updated_by: actorUserId
        }
      });
      typeIdByCode.set(normalizedCode, upsertedType.id);
    }

    const entityTypeVocabIdByCode = new Map<string, string>();
    for (const demo of DEMO_VOCABULARIES) {
      const typeId = typeIdByCode.get(demo.type_code);
      if (!typeId) continue;
      const normalizedCode = demo.code.trim().toUpperCase();
      const upsertedVocab = await tx.vocabulary.upsert({
        where: {
          tenant_id_type_vocabulaire_id_code: {
            tenant_id: tenantId,
            type_vocabulaire_id: typeId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          type_vocabulaire_id: typeId,
          code: normalizedCode,
          libelle_fr: demo.libelle_fr,
          libelle_ar: demo.libelle_ar,
          ordre_affichage: demo.ordre_affichage,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        }
      });
      if (demo.type_code === "TYPE_ENTITE") {
        entityTypeVocabIdByCode.set(normalizedCode, upsertedVocab.id);
      }
    }

    for (const param of generalParameters) {
      const normalizedCode = param.code.trim().toUpperCase();
      await tx.generalParameter.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {
          libelle_fr: param.libelle_fr,
          libelle_ar: param.libelle_ar,
          description: param.description,
          modifiable: param.modifiable,
          updated_by: actorUserId
        },
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: param.libelle_fr,
          libelle_ar: param.libelle_ar,
          type_valeur: param.type_valeur,
          valeur_numerique: param.valeur_numerique,
          valeur_string: param.valeur_string,
          modifiable: param.modifiable,
          description: param.description,
          created_by: actorUserId,
          updated_by: actorUserId
        }
      });
    }

    const sectorByCode = new Map<string, { id: string; path: string }>();
    for (const sector of DEMO_SECTORS) {
      const normalizedCode = sector.code.trim().toUpperCase();
      const typeEntiteId = entityTypeVocabIdByCode.get(
        sector.type_entite_code.trim().toUpperCase()
      );
      if (!typeEntiteId) continue;

      const parentEntry = sector.parent_code
        ? (sectorByCode.get(sector.parent_code.trim().toUpperCase()) ?? null)
        : null;
      const parentId = parentEntry?.id ?? null;

      const existingSector = await tx.sectorZone.findUnique({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        select: { id: true, path: true }
      });

      if (existingSector) {
        sectorByCode.set(normalizedCode, existingSector);
        continue;
      }

      const newId = crypto.randomUUID();
      const computedPath = parentEntry ? `${parentEntry.path}${newId}/` : `/${newId}/`;

      const createdSector = await tx.sectorZone.create({
        data: {
          id: newId,
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: sector.libelle_fr,
          libelle_ar: sector.libelle_ar,
          type_entite_id: typeEntiteId,
          parent_id: parentId,
          path: computedPath,
          statut: "ACTIF",
          description: sector.description,
          created_by: actorUserId,
          updated_by: actorUserId
        },
        select: { id: true, path: true }
      });
      sectorByCode.set(normalizedCode, createdSector);
    }
  });

  return {
    vocabularyTypesCount: vocabularyTypes.length,
    demoVocabulariesCount: DEMO_VOCABULARIES.length,
    parametersCount: generalParameters.length,
    demoSectorsCount: DEMO_SECTORS.length
  };
}

const DEFAULT_DEMO_TENANT_ID = "00000000-0000-4000-8000-000000000001";
const DEFAULT_SYSTEM_USER_ID = "00000000-0000-4000-8000-000000000000";

async function main(): Promise<void> {
  const tenantId = process.env["SEED_TENANT_ID"] ?? DEFAULT_DEMO_TENANT_ID;
  const actorUserId = process.env["SEED_USER_ID"] ?? DEFAULT_SYSTEM_USER_ID;

  const prisma = new PrismaClient();
  try {
    const result = await seedTenantReferentials(prisma, tenantId, actorUserId);
    console.log("============================================================");
    console.log("[commercial-service:seed] Référentiels initialisés :");
    console.log(`  Tenant ID              : ${tenantId}`);
    console.log(`  Types de vocabulaires  : ${String(result.vocabularyTypesCount)}`);
    console.log(`  Paramètres généraux    : ${String(result.parametersCount)}`);
    console.log(`  Secteurs / Directions  : ${String(result.demoSectorsCount)}`);
    console.log("============================================================");
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((error: unknown) => {
    console.error("[commercial-service:seed] Failed:", error);
    process.exit(1);
  });
}
