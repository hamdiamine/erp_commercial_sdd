-- Phase 2 Lot 1A Delta: Consolidated StockMovementType (14 values), Reversal FK (mouvement_origine_id),
-- Consumption beneficiary reference (beneficiaire_ref) & Model A period lock parameter (DATE_VERROUILLAGE_STOCK).
-- Strictly non-destructive: migrates any existing SORTIE_VENTE / AJUSTEMENT_MANUEL rows in place.

-- 1. Evolve StockMovementType enum non-destructively (9 -> 14 consolidated values)
CREATE TYPE "StockMovementType_new" AS ENUM (
    'INITIALISATION',
    'ENTREE_ACHAT',
    'RETOUR_CLIENT',
    'TRANSFERT_ENTREE',
    'INVENTAIRE_PLUS',
    'ANNULATION_SORTIE',
    'AJUSTEMENT_ENTREE',
    'LIVRAISON',
    'CONSOMMATION',
    'RETOUR_FOURNISSEUR',
    'TRANSFERT_SORTIE',
    'INVENTAIRE_MOINS',
    'ANNULATION_ENTREE',
    'AJUSTEMENT_SORTIE'
);

ALTER TABLE "stk_mouvement"
ALTER COLUMN "type_mouvement" TYPE "StockMovementType_new"
USING (
    CASE "type_mouvement"::text
        WHEN 'SORTIE_VENTE' THEN 'LIVRAISON'
        WHEN 'AJUSTEMENT_MANUEL' THEN
            CASE "sens"::text
                WHEN 'ENTREE' THEN 'AJUSTEMENT_ENTREE'
                ELSE 'AJUSTEMENT_SORTIE'
            END
        ELSE "type_mouvement"::text
    END
)::"StockMovementType_new";

ALTER TYPE "StockMovementType" RENAME TO "StockMovementType_old";
ALTER TYPE "StockMovementType_new" RENAME TO "StockMovementType";
DROP TYPE "StockMovementType_old";

-- 2. Extend StockSourceDocType enum additively
ALTER TYPE "StockSourceDocType" ADD VALUE IF NOT EXISTS 'INITIALIZATION';
ALTER TYPE "StockSourceDocType" ADD VALUE IF NOT EXISTS 'CONSUMPTION';
ALTER TYPE "StockSourceDocType" ADD VALUE IF NOT EXISTS 'REVERSAL';

-- 3. Add reversal link and beneficiary reference to stk_mouvement
ALTER TABLE "stk_mouvement"
ADD COLUMN "mouvement_origine_id" UUID,
ADD COLUMN "beneficiaire_ref" VARCHAR(150);

CREATE INDEX "stk_mouvement_tenant_id_mouvement_origine_id_idx"
ON "stk_mouvement"("tenant_id", "mouvement_origine_id");

CREATE UNIQUE INDEX "uq_stk_mouvement_tenant_origine"
ON "stk_mouvement"("tenant_id", "mouvement_origine_id")
WHERE "mouvement_origine_id" IS NOT NULL;

ALTER TABLE "stk_mouvement"
ADD CONSTRAINT "stk_mouvement_mouvement_origine_id_fkey"
FOREIGN KEY ("mouvement_origine_id") REFERENCES "stk_mouvement"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- 4. Idempotent backfill for DATE_VERROUILLAGE_STOCK (Model A continuous ledger lock date, nullable)
INSERT INTO "ref_parametre_general" (
    "id", "tenant_id", "code", "libelle_fr", "libelle_ar", "type_valeur",
    "valeur_numerique", "valeur_string", "modifiable", "description",
    "created_at", "created_by", "updated_at", "updated_by", "version_lock"
)
SELECT
    gen_random_uuid(),
    t.tenant_id,
    'DATE_VERROUILLAGE_STOCK',
    'Date de verrouillage du Grand Livre de stock',
    'تاريخ إغلاق دفتر حركات المخزون',
    'STRING'::"GeneralParameterValueType",
    NULL,
    NULL,
    false,
    'Date ISO (YYYY-MM-DD) de dernière clôture d''exercice stock (Modèle A). Tout mouvement ou contre-passation daté <= cette date est rejeté (ERR-STK-PERIOD-LOCKED).',
    CURRENT_TIMESTAMP,
    '00000000-0000-4000-8000-000000000000'::uuid,
    CURRENT_TIMESTAMP,
    '00000000-0000-4000-8000-000000000000'::uuid,
    1
FROM (SELECT DISTINCT "tenant_id" FROM "ref_parametre_general") t
ON CONFLICT ("tenant_id", "code") DO NOTHING;
