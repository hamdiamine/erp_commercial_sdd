-- CreateTable ref_tva
CREATE TABLE IF NOT EXISTS "ref_tva" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "taux" DECIMAL(5,2) NOT NULL,
    "libelle" VARCHAR(120) NOT NULL,
    "libelle_ar" VARCHAR(120),
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_tva_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_tva_taux_range" CHECK ("taux" >= 0 AND "taux" <= 100)
);

CREATE INDEX IF NOT EXISTS "ref_tva_tenant_id_idx" ON "ref_tva"("tenant_id");
CREATE UNIQUE INDEX IF NOT EXISTS "ref_tva_tenant_id_code_key" ON "ref_tva"("tenant_id", "code");
CREATE UNIQUE INDEX IF NOT EXISTS "ref_tva_tenant_id_lower_code_key" ON "ref_tva"("tenant_id", LOWER("code"));

-- Clear pre-Lot3A catalog rows before replacing static enums with mandatory FKs (re-seeded idempotently by seed.ts)
DELETE FROM "ref_article_service";
DELETE FROM "ref_sous_famille_article";
DELETE FROM "ref_famille_article";

-- Refactor ref_famille_article: replace nature enum & taux_tva_defaut with nature_id & tva_defaut_id
ALTER TABLE "ref_famille_article"
    DROP COLUMN IF EXISTS "nature",
    DROP COLUMN IF EXISTS "taux_tva_defaut",
    ADD COLUMN "nature_id" UUID NOT NULL,
    ADD COLUMN "tva_defaut_id" UUID NOT NULL;

CREATE INDEX "ref_famille_article_tenant_id_nature_id_idx" ON "ref_famille_article"("tenant_id", "nature_id");
CREATE INDEX "ref_famille_article_tenant_id_tva_defaut_id_idx" ON "ref_famille_article"("tenant_id", "tva_defaut_id");

ALTER TABLE "ref_famille_article"
    ADD CONSTRAINT "ref_famille_article_nature_id_fkey"
    FOREIGN KEY ("nature_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ref_famille_article"
    ADD CONSTRAINT "ref_famille_article_tva_defaut_id_fkey"
    FOREIGN KEY ("tva_defaut_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Refactor ref_article_service: replace type_article enum with type_article_id, add type_entite_indexation_id, drop prix_unitaire_ht & taux_tva
ALTER TABLE "ref_article_service"
    DROP CONSTRAINT IF EXISTS "ref_article_service_prix_non_negative",
    DROP COLUMN IF EXISTS "type_article",
    DROP COLUMN IF EXISTS "prix_unitaire_ht",
    DROP COLUMN IF EXISTS "taux_tva",
    ADD COLUMN "type_article_id" UUID NOT NULL,
    ADD COLUMN "type_entite_indexation_id" UUID;

CREATE INDEX "ref_article_service_tenant_id_type_article_id_idx" ON "ref_article_service"("tenant_id", "type_article_id");
CREATE INDEX "ref_article_service_tenant_id_type_entite_indexation_id_idx" ON "ref_article_service"("tenant_id", "type_entite_indexation_id");

ALTER TABLE "ref_article_service"
    ADD CONSTRAINT "ref_article_service_type_article_id_fkey"
    FOREIGN KEY ("type_article_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ref_article_service"
    ADD CONSTRAINT "ref_article_service_type_entite_indexation_id_fkey"
    FOREIGN KEY ("type_entite_indexation_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Drop obsolete static enums
DROP TYPE IF EXISTS "ArticleNature";
DROP TYPE IF EXISTS "ArticleType";
