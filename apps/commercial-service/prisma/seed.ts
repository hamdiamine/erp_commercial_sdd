import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient, type GeneralParameterValueType } from "../src/generated/prisma/index.js";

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

const DEMO_VOCABULARIES: readonly DemoVocabularySeedRecord[] = [
  { type_code: "MARQUE", code: "MRQ-01", libelle_fr: "Marque Alpha", libelle_ar: "علامة ألفا", ordre_affichage: 1 },
  { type_code: "MARQUE", code: "MRQ-02", libelle_fr: "Marque Beta", libelle_ar: "علامة بيتا", ordre_affichage: 2 },
  { type_code: "MODELE", code: "MOD-01", libelle_fr: "Modèle Standard", libelle_ar: "موديل قياسي", ordre_affichage: 1 },
  { type_code: "MODELE", code: "MOD-02", libelle_fr: "Modèle Pro", libelle_ar: "موديل احترافي", ordre_affichage: 2 },
  { type_code: "CATEGORIE_ARTICLE", code: "ART-CAT-01", libelle_fr: "Services Conseil", libelle_ar: "خدمات استشارية", ordre_affichage: 1 },
  { type_code: "CATEGORIE_ARTICLE", code: "ART-CAT-02", libelle_fr: "Équipements IT", libelle_ar: "معدات إعلامية", ordre_affichage: 2 }
];

export async function seedTenantReferentials(
  prisma: PrismaClient,
  tenantId: string,
  actorUserId: string
): Promise<{ vocabularyTypesCount: number; demoVocabulariesCount: number; parametersCount: number }> {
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

    for (const demo of DEMO_VOCABULARIES) {
      const typeId = typeIdByCode.get(demo.type_code);
      if (!typeId) continue;
      const normalizedCode = demo.code.trim().toUpperCase();
      await tx.vocabulary.upsert({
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
  });

  return {
    vocabularyTypesCount: vocabularyTypes.length,
    demoVocabulariesCount: DEMO_VOCABULARIES.length,
    parametersCount: generalParameters.length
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
    console.log("[commercial-service:seed] Référentiels Lot 1 initialisés :");
    console.log(`  Tenant ID              : ${tenantId}`);
    console.log(`  Types de vocabulaires  : ${String(result.vocabularyTypesCount)}`);
    console.log(`  Paramètres généraux    : ${String(result.parametersCount)}`);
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
