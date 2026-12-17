-- CreateTable ref_tarification
CREATE TABLE IF NOT EXISTS "ref_tarification" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "secteur_zone_id" UUID,
    "categorie_client_id" UUID,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_tarification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ref_tarification_tenant_id_idx"
    ON "ref_tarification"("tenant_id");
CREATE INDEX IF NOT EXISTS "ref_tarification_tenant_id_article_id_idx"
    ON "ref_tarification"("tenant_id", "article_id");
CREATE INDEX IF NOT EXISTS "ref_tarification_tenant_id_secteur_zone_id_idx"
    ON "ref_tarification"("tenant_id", "secteur_zone_id");
CREATE INDEX IF NOT EXISTS "ref_tarification_tenant_id_categorie_client_id_idx"
    ON "ref_tarification"("tenant_id", "categorie_client_id");

-- Contrainte d'unicité sur la combinaison d'axes (PostgreSQL 15+ NULLS NOT DISTINCT)
CREATE UNIQUE INDEX IF NOT EXISTS "ref_tarification_tenant_axes_unique"
    ON "ref_tarification"("tenant_id", "article_id", "secteur_zone_id", "categorie_client_id")
    NULLS NOT DISTINCT;

ALTER TABLE "ref_tarification"
    ADD CONSTRAINT "ref_tarification_article_id_fkey"
    FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ref_tarification"
    ADD CONSTRAINT "ref_tarification_secteur_zone_id_fkey"
    FOREIGN KEY ("secteur_zone_id") REFERENCES "ref_secteur_zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable ref_tarification_periode
CREATE TABLE IF NOT EXISTS "ref_tarification_periode" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "tarification_id" UUID NOT NULL,
    "tva_id" UUID NOT NULL,
    "prix_unitaire_ht" DECIMAL(15,3) NOT NULL,
    "date_debut" DATE NOT NULL,
    "date_fin" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_tarification_periode_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_tarification_periode_prix_non_negative" CHECK ("prix_unitaire_ht" >= 0),
    CONSTRAINT "ref_tarification_periode_dates_valid" CHECK ("date_fin" IS NULL OR "date_fin" >= "date_debut")
);

CREATE INDEX IF NOT EXISTS "ref_tarification_periode_tenant_id_tarification_id_date_debut_idx"
    ON "ref_tarification_periode"("tenant_id", "tarification_id", "date_debut");
CREATE INDEX IF NOT EXISTS "ref_tarification_periode_tenant_id_tva_id_idx"
    ON "ref_tarification_periode"("tenant_id", "tva_id");

-- Index unique partiel garantissant une seule période ouverte (date_fin IS NULL) par tarification
CREATE UNIQUE INDEX IF NOT EXISTS "ref_tarification_periode_single_open_idx"
    ON "ref_tarification_periode"("tenant_id", "tarification_id")
    WHERE "date_fin" IS NULL;

ALTER TABLE "ref_tarification_periode"
    ADD CONSTRAINT "ref_tarification_periode_tarification_id_fkey"
    FOREIGN KEY ("tarification_id") REFERENCES "ref_tarification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ref_tarification_periode"
    ADD CONSTRAINT "ref_tarification_periode_tva_id_fkey"
    FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
