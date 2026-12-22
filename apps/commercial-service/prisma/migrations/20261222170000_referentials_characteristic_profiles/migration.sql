-- AlterTable: Add marque_id and modele_id to ref_article_service
ALTER TABLE "ref_article_service"
ADD COLUMN "marque_id" UUID,
ADD COLUMN "modele_id" UUID;

-- CreateIndex on ref_article_service
CREATE INDEX "ref_article_service_tenant_id_marque_id_idx" ON "ref_article_service"("tenant_id", "marque_id");
CREATE INDEX "ref_article_service_tenant_id_modele_id_idx" ON "ref_article_service"("tenant_id", "modele_id");

-- AddForeignKey on ref_article_service
ALTER TABLE "ref_article_service"
ADD CONSTRAINT "ref_article_service_marque_id_fkey"
FOREIGN KEY ("marque_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ref_article_service"
ADD CONSTRAINT "ref_article_service_modele_id_fkey"
FOREIGN KEY ("modele_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Check constraint: modele_id requires marque_id
ALTER TABLE "ref_article_service"
ADD CONSTRAINT "ref_article_service_model_requires_brand_chk"
CHECK ("modele_id" IS NULL OR "marque_id" IS NOT NULL);

-- CreateTable: ref_profil_caracteristique
CREATE TABLE "ref_profil_caracteristique" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "type_article_id" UUID NOT NULL,
    "marque_id" UUID,
    "modele_id" UUID,
    "heriter_parent" BOOLEAN NOT NULL DEFAULT true,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_profil_caracteristique_pkey" PRIMARY KEY ("id")
);

-- CreateIndex on ref_profil_caracteristique
CREATE INDEX "ref_profil_caracteristique_tenant_id_idx" ON "ref_profil_caracteristique"("tenant_id");
CREATE INDEX "ref_profil_caracteristique_tenant_id_type_article_id_idx" ON "ref_profil_caracteristique"("tenant_id", "type_article_id");
CREATE INDEX "ref_profil_caracteristique_tenant_id_marque_id_idx" ON "ref_profil_caracteristique"("tenant_id", "marque_id");
CREATE INDEX "ref_profil_caracteristique_tenant_id_modele_id_idx" ON "ref_profil_caracteristique"("tenant_id", "modele_id");

-- Unique NULLS NOT DISTINCT constraint on (tenant_id, type_article_id, marque_id, modele_id)
ALTER TABLE "ref_profil_caracteristique"
ADD CONSTRAINT "ref_profil_caracteristique_tenant_axes_unique"
UNIQUE NULLS NOT DISTINCT ("tenant_id", "type_article_id", "marque_id", "modele_id");

-- Check constraint: modele_id requires marque_id
ALTER TABLE "ref_profil_caracteristique"
ADD CONSTRAINT "ref_profil_caracteristique_model_requires_brand_chk"
CHECK ("modele_id" IS NULL OR "marque_id" IS NOT NULL);

-- AddForeignKey on ref_profil_caracteristique
ALTER TABLE "ref_profil_caracteristique"
ADD CONSTRAINT "ref_profil_caracteristique_type_article_id_fkey"
FOREIGN KEY ("type_article_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ref_profil_caracteristique"
ADD CONSTRAINT "ref_profil_caracteristique_marque_id_fkey"
FOREIGN KEY ("marque_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ref_profil_caracteristique"
ADD CONSTRAINT "ref_profil_caracteristique_modele_id_fkey"
FOREIGN KEY ("modele_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: ref_profil_caracteristique_ligne
CREATE TABLE "ref_profil_caracteristique_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "profil_id" UUID NOT NULL,
    "type_caracteristique_id" UUID NOT NULL,
    "saisie_libre" BOOLEAN NOT NULL DEFAULT true,
    "type_vocabulaire_id" UUID,
    "obligatoire" BOOLEAN NOT NULL DEFAULT false,
    "ordre_affichage" INTEGER NOT NULL DEFAULT 0,
    "unite_affichage" VARCHAR(20),
    "inclure_designation_pdf" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ref_profil_caracteristique_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateIndex on ref_profil_caracteristique_ligne
CREATE INDEX "ref_profil_caracteristique_ligne_tenant_id_profil_id_idx" ON "ref_profil_caracteristique_ligne"("tenant_id", "profil_id");
CREATE INDEX "ref_profil_caracteristique_ligne_tenant_id_type_caracterist_idx" ON "ref_profil_caracteristique_ligne"("tenant_id", "type_caracteristique_id");
CREATE UNIQUE INDEX "ref_profil_caracteristique_ligne_tenant_id_profil_id_type_c_key" ON "ref_profil_caracteristique_ligne"("tenant_id", "profil_id", "type_caracteristique_id");

-- Check constraint: saisie_libre vs type_vocabulaire_id
ALTER TABLE "ref_profil_caracteristique_ligne"
ADD CONSTRAINT "ref_profil_caracteristique_ligne_vocab_chk"
CHECK (("saisie_libre" = true AND "type_vocabulaire_id" IS NULL) OR ("saisie_libre" = false AND "type_vocabulaire_id" IS NOT NULL));

-- AddForeignKey on ref_profil_caracteristique_ligne
ALTER TABLE "ref_profil_caracteristique_ligne"
ADD CONSTRAINT "ref_profil_caracteristique_ligne_profil_id_fkey"
FOREIGN KEY ("profil_id") REFERENCES "ref_profil_caracteristique"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ref_profil_caracteristique_ligne"
ADD CONSTRAINT "ref_profil_caracteristique_ligne_type_caracteristique_id_fkey"
FOREIGN KEY ("type_caracteristique_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ref_profil_caracteristique_ligne"
ADD CONSTRAINT "ref_profil_caracteristique_ligne_type_vocabulaire_id_fkey"
FOREIGN KEY ("type_vocabulaire_id") REFERENCES "ref_type_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: ref_article_caracteristique
CREATE TABLE "ref_article_caracteristique" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "type_caracteristique_id" UUID NOT NULL,
    "valeur_texte" VARCHAR(255),
    "valeur_vocabulaire_id" UUID,

    CONSTRAINT "ref_article_caracteristique_pkey" PRIMARY KEY ("id")
);

-- CreateIndex on ref_article_caracteristique
CREATE INDEX "ref_article_caracteristique_tenant_id_article_id_idx" ON "ref_article_caracteristique"("tenant_id", "article_id");
CREATE INDEX "ref_article_caracteristique_tenant_id_type_caracteristique__idx" ON "ref_article_caracteristique"("tenant_id", "type_caracteristique_id");
CREATE UNIQUE INDEX "ref_article_caracteristique_tenant_id_article_id_type_carac_key" ON "ref_article_caracteristique"("tenant_id", "article_id", "type_caracteristique_id");

-- AddForeignKey on ref_article_caracteristique
ALTER TABLE "ref_article_caracteristique"
ADD CONSTRAINT "ref_article_caracteristique_article_id_fkey"
FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ref_article_caracteristique"
ADD CONSTRAINT "ref_article_caracteristique_type_caracteristique_id_fkey"
FOREIGN KEY ("type_caracteristique_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ref_article_caracteristique"
ADD CONSTRAINT "ref_article_caracteristique_valeur_vocabulaire_id_fkey"
FOREIGN KEY ("valeur_vocabulaire_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
