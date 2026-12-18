-- CreateEnum
CREATE TYPE "PriceListScope" AS ENUM ('GLOBAL', 'CATEGORIE_CLIENT', 'CLIENT', 'CONTRAT');

-- CreateEnum
CREATE TYPE "PriceListStatus" AS ENUM ('BROUILLON', 'ACTIVE', 'ARCHIVEE');

-- CreateTable
CREATE TABLE "ref_fiche_tarif" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "intitule" VARCHAR(150) NOT NULL,
    "portee" "PriceListScope" NOT NULL,
    "client_id" UUID,
    "categorie_client_id" UUID,
    "devis_origine_id" UUID,
    "devise" CHAR(3) NOT NULL DEFAULT 'TND',
    "date_debut" DATE NOT NULL,
    "date_fin" DATE NOT NULL,
    "statut" "PriceListStatus" NOT NULL DEFAULT 'BROUILLON',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_fiche_tarif_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_fiche_tarif_dates_check" CHECK ("date_fin" >= "date_debut")
);

-- CreateTable
CREATE TABLE "ref_fiche_tarif_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "fiche_tarif_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "qte_min" DECIMAL(12,3) NOT NULL DEFAULT 1.000,
    "qte_max" DECIMAL(12,3) NOT NULL DEFAULT 999999.000,
    "prix_unitaire_ht" DECIMAL(15,3) NOT NULL,
    "taux_remise_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,

    CONSTRAINT "ref_fiche_tarif_ligne_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_fiche_tarif_ligne_qte_check" CHECK ("qte_min" > 0 AND "qte_max" >= "qte_min"),
    CONSTRAINT "ref_fiche_tarif_ligne_prix_check" CHECK ("prix_unitaire_ht" >= 0),
    CONSTRAINT "ref_fiche_tarif_ligne_remise_check" CHECK ("taux_remise_pct" >= 0 AND "taux_remise_pct" <= 100)
);

-- CreateTable
CREATE TABLE "ref_formule_penalite" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "intitule" VARCHAR(120) NOT NULL,
    "expression" VARCHAR(300) NOT NULL,
    "taux_fixe_pct" DECIMAL(6,4) NOT NULL DEFAULT 0.1000,
    "plafond_pct" DECIMAL(5,2) NOT NULL DEFAULT 5.00,
    "jours_franchise" INTEGER NOT NULL DEFAULT 0,
    "modifiable_facture" BOOLEAN NOT NULL DEFAULT true,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_formule_penalite_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_formule_penalite_plafond_check" CHECK ("plafond_pct" >= 0 AND "plafond_pct" <= 100),
    CONSTRAINT "ref_formule_penalite_franchise_check" CHECK ("jours_franchise" >= 0)
);

-- CreateIndex
CREATE INDEX "ref_fiche_tarif_tenant_id_idx" ON "ref_fiche_tarif"("tenant_id");
CREATE INDEX "ref_fiche_tarif_tenant_id_portee_idx" ON "ref_fiche_tarif"("tenant_id", "portee");
CREATE INDEX "ref_fiche_tarif_tenant_id_client_id_idx" ON "ref_fiche_tarif"("tenant_id", "client_id");
CREATE INDEX "ref_fiche_tarif_tenant_id_categorie_client_id_idx" ON "ref_fiche_tarif"("tenant_id", "categorie_client_id");
CREATE INDEX "ref_fiche_tarif_tenant_id_statut_idx" ON "ref_fiche_tarif"("tenant_id", "statut");
CREATE UNIQUE INDEX "ref_fiche_tarif_tenant_id_code_key" ON "ref_fiche_tarif"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "ref_fiche_tarif_ligne_tenant_id_fiche_tarif_id_idx" ON "ref_fiche_tarif_ligne"("tenant_id", "fiche_tarif_id");
CREATE INDEX "ref_fiche_tarif_ligne_tenant_id_fiche_tarif_id_article_id_idx" ON "ref_fiche_tarif_ligne"("tenant_id", "fiche_tarif_id", "article_id");
CREATE INDEX "ref_fiche_tarif_ligne_tenant_id_article_id_idx" ON "ref_fiche_tarif_ligne"("tenant_id", "article_id");

-- CreateIndex
CREATE INDEX "ref_formule_penalite_tenant_id_idx" ON "ref_formule_penalite"("tenant_id");
CREATE INDEX "ref_formule_penalite_tenant_id_statut_idx" ON "ref_formule_penalite"("tenant_id", "statut");
CREATE UNIQUE INDEX "ref_formule_penalite_tenant_id_code_key" ON "ref_formule_penalite"("tenant_id", "code");

-- AddForeignKey
ALTER TABLE "ref_fiche_tarif"
ADD CONSTRAINT "ref_fiche_tarif_client_id_fkey"
FOREIGN KEY ("client_id") REFERENCES "ref_client"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_fiche_tarif"
ADD CONSTRAINT "ref_fiche_tarif_categorie_client_id_fkey"
FOREIGN KEY ("categorie_client_id") REFERENCES "ref_categorie_client"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_fiche_tarif_ligne"
ADD CONSTRAINT "ref_fiche_tarif_ligne_fiche_tarif_id_fkey"
FOREIGN KEY ("fiche_tarif_id") REFERENCES "ref_fiche_tarif"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_fiche_tarif_ligne"
ADD CONSTRAINT "ref_fiche_tarif_ligne_article_id_fkey"
FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
