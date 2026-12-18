-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('SOLVABLE', 'MOYENNEMENT_SOLVABLE', 'A_RISQUE', 'PONCTUEL');

-- CreateEnum
CREATE TYPE "CustomerType" AS ENUM ('MORALE', 'PHYSIQUE', 'ADMINISTRATION_PUBLIQUE');

-- CreateEnum
CREATE TYPE "CustomerStatus" AS ENUM ('ACTIF', 'INACTIF', 'BLOQUE_RECOUVREMENT', 'CONTENTIEUX');

-- CreateTable
CREATE TABLE "ref_categorie_client" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "libelle_fr" VARCHAR(100) NOT NULL,
    "libelle_ar" VARCHAR(100),
    "niveau_risque" "RiskLevel" NOT NULL DEFAULT 'MOYENNEMENT_SOLVABLE',
    "encours_defaut_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "remise_max_pct" DECIMAL(5,2) DEFAULT 10.00,
    "delai_alerte_contentieux_j" INTEGER NOT NULL DEFAULT 60,
    "blocage_auto_impaye" BOOLEAN NOT NULL DEFAULT true,
    "scenario_relance_id" UUID,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_categorie_client_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_categorie_client_encours_check" CHECK ("encours_defaut_tnd" >= 0),
    CONSTRAINT "ref_categorie_client_remise_check" CHECK ("remise_max_pct" IS NULL OR ("remise_max_pct" >= 0 AND "remise_max_pct" <= 100)),
    CONSTRAINT "ref_categorie_client_delai_check" CHECK ("delai_alerte_contentieux_j" >= 1)
);

-- CreateTable
CREATE TABLE "ref_client" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code_client" VARCHAR(20) NOT NULL,
    "raison_sociale" VARCHAR(200) NOT NULL,
    "type_client" "CustomerType" NOT NULL DEFAULT 'MORALE',
    "matricule_fiscal" VARCHAR(30) NOT NULL,
    "registre_rne" VARCHAR(40),
    "email_facturation" VARCHAR(150) NOT NULL,
    "telephone" VARCHAR(30) NOT NULL,
    "adresse" TEXT NOT NULL,
    "categorie_client_id" UUID NOT NULL,
    "niveau_risque" "RiskLevel" NOT NULL,
    "secteur_zone_id" UUID NOT NULL,
    "commercial_user_id" UUID NOT NULL,
    "modalite_paiement_id" UUID,
    "encours_autorise_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "encours_consomme_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "exonere_tva" BOOLEAN NOT NULL DEFAULT false,
    "fodec_exempt" BOOLEAN NOT NULL DEFAULT false,
    "stamp_duty_exempt" BOOLEAN NOT NULL DEFAULT false,
    "vat_suspension_cert_number" VARCHAR(80),
    "vat_suspension_po_ref" VARCHAR(80),
    "vat_suspension_valid_from" DATE,
    "vat_suspension_valid_until" DATE,
    "statut" "CustomerStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_client_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_client_encours_autorise_check" CHECK ("encours_autorise_tnd" >= 0),
    CONSTRAINT "ref_client_vat_suspension_dates_check" CHECK (
        "vat_suspension_valid_from" IS NULL
        OR "vat_suspension_valid_until" IS NULL
        OR "vat_suspension_valid_until" >= "vat_suspension_valid_from"
    )
);

-- CreateIndex
CREATE INDEX "ref_categorie_client_tenant_id_idx" ON "ref_categorie_client"("tenant_id");
CREATE INDEX "ref_categorie_client_tenant_id_niveau_risque_idx" ON "ref_categorie_client"("tenant_id", "niveau_risque");
CREATE INDEX "ref_categorie_client_tenant_id_scenario_relance_id_idx" ON "ref_categorie_client"("tenant_id", "scenario_relance_id");
CREATE UNIQUE INDEX "ref_categorie_client_tenant_id_code_key" ON "ref_categorie_client"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "ref_client_tenant_id_idx" ON "ref_client"("tenant_id");
CREATE INDEX "ref_client_tenant_id_matricule_fiscal_idx" ON "ref_client"("tenant_id", "matricule_fiscal");
CREATE INDEX "ref_client_tenant_id_categorie_client_id_idx" ON "ref_client"("tenant_id", "categorie_client_id");
CREATE INDEX "ref_client_tenant_id_secteur_zone_id_idx" ON "ref_client"("tenant_id", "secteur_zone_id");
CREATE INDEX "ref_client_tenant_id_statut_idx" ON "ref_client"("tenant_id", "statut");
CREATE UNIQUE INDEX "ref_client_tenant_id_code_client_key" ON "ref_client"("tenant_id", "code_client");

-- Partial unique index: unique active MF per tenant (ERR-CLI-001)
CREATE UNIQUE INDEX "ref_client_active_mf_unique"
ON "ref_client" ("tenant_id", "matricule_fiscal")
WHERE "statut" <> 'INACTIF';

-- AddForeignKey
ALTER TABLE "ref_tarification"
ADD CONSTRAINT "ref_tarification_categorie_client_id_fkey"
FOREIGN KEY ("categorie_client_id") REFERENCES "ref_categorie_client"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_categorie_client"
ADD CONSTRAINT "ref_categorie_client_scenario_relance_id_fkey"
FOREIGN KEY ("scenario_relance_id") REFERENCES "ref_motif_action"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_client"
ADD CONSTRAINT "ref_client_categorie_client_id_fkey"
FOREIGN KEY ("categorie_client_id") REFERENCES "ref_categorie_client"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_client"
ADD CONSTRAINT "ref_client_secteur_zone_id_fkey"
FOREIGN KEY ("secteur_zone_id") REFERENCES "ref_secteur_zone"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_client"
ADD CONSTRAINT "ref_client_modalite_paiement_id_fkey"
FOREIGN KEY ("modalite_paiement_id") REFERENCES "ref_modalite_paiement"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
