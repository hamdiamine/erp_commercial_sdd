-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('EN_COURS', 'EN_VALIDATION', 'VALIDEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "PaymentSettlementStatus" AS ENUM ('NON_REGLEE', 'REGLEE_PARTIELLEMENT', 'REGLEE_TOTALEMENT');

-- CreateEnum
CREATE TYPE "PaymentScheduleStatus" AS ENUM ('EN_ATTENTE', 'REGLEE_PARTIELLEMENT', 'REGLEE');

-- CreateTable
CREATE TABLE "com_facture" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reference_facture" VARCHAR(40) NOT NULL,
    "has_legal_number" BOOLEAN NOT NULL DEFAULT false,
    "exercice_comptable" INTEGER NOT NULL,
    "commande_id" UUID,
    "client_id" UUID NOT NULL,
    "secteur_zone_id" UUID NOT NULL,
    "modalite_paiement_id" UUID NOT NULL,
    "formule_penalite_id" UUID,
    "date_facture" DATE NOT NULL,
    "date_echeance" DATE NOT NULL,
    "nb_jours_retard_penalite" INTEGER NOT NULL DEFAULT 0,
    "penalite_calculee_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "penalite_appliquee_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "penalite_surchargee" BOOLEAN NOT NULL DEFAULT false,
    "penalite_motif_surcharge" TEXT,
    "montant_brut_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_remise" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_fodec" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_base_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva_suspendue" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "timbre_fiscal_applique" BOOLEAN NOT NULL DEFAULT false,
    "timbre_fiscal" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "net_a_payer_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "reliquat_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "vat_suspension_applied" BOOLEAN NOT NULL DEFAULT false,
    "vat_suspension_cert_snapshot" VARCHAR(80),
    "vat_suspension_po_snapshot" VARCHAR(80),
    "montant_lettres_fr" TEXT,
    "montant_lettres_ar" TEXT,
    "ventilation_tva_json" JSONB NOT NULL DEFAULT '[]',
    "client_snapshot_json" JSONB NOT NULL,
    "tenant_snapshot_json" JSONB,
    "notes" TEXT,
    "statut_facture" "InvoiceStatus" NOT NULL DEFAULT 'EN_COURS',
    "statut_reglement" "PaymentSettlementStatus" NOT NULL DEFAULT 'NON_REGLEE',
    "validated_by" UUID,
    "validated_at" TIMESTAMPTZ(6),
    "motif_annulation_validation" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "com_facture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_facture_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "facture_id" UUID NOT NULL,
    "commande_ligne_id" UUID,
    "ordre" INTEGER NOT NULL,
    "article_id" UUID NOT NULL,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "designation_complementaire" VARCHAR(300),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "quantite" DECIMAL(12,3) NOT NULL,
    "prix_unitaire_ht" DECIMAL(15,3) NOT NULL,
    "prix_verrouille" BOOLEAN NOT NULL DEFAULT true,
    "tarif_source" "TariffSource" NOT NULL,
    "tarif_source_id" UUID,
    "discount_type" "LineDiscountType" NOT NULL DEFAULT 'PERCENT',
    "taux_remise_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "remise_fixe_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "remise_depasse_plafond" BOOLEAN NOT NULL DEFAULT false,
    "soumis_fodec" BOOLEAN NOT NULL DEFAULT false,
    "tva_id" UUID NOT NULL,
    "tva_code_snapshot" VARCHAR(20) NOT NULL,
    "taux_tva_theorique" DECIMAL(5,2) NOT NULL,
    "taux_tva_effectif" DECIMAL(5,2) NOT NULL,
    "brut_ht" DECIMAL(15,3) NOT NULL,
    "montant_remise" DECIMAL(15,3) NOT NULL,
    "net_ht" DECIMAL(15,3) NOT NULL,
    "montant_fodec" DECIMAL(15,3) NOT NULL,
    "base_tva" DECIMAL(15,3) NOT NULL,
    "montant_tva" DECIMAL(15,3) NOT NULL,
    "montant_ttc" DECIMAL(15,3) NOT NULL,

    CONSTRAINT "com_facture_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_echeancier_paiement" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "facture_id" UUID NOT NULL,
    "numero_tranche" INTEGER NOT NULL,
    "pourcentage" DECIMAL(5,2) NOT NULL,
    "date_echeance" DATE NOT NULL,
    "montant_tnd" DECIMAL(15,3) NOT NULL,
    "montant_regle_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "statut" "PaymentScheduleStatus" NOT NULL DEFAULT 'EN_ATTENTE',

    CONSTRAINT "com_echeancier_paiement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "com_facture_tenant_id_idx" ON "com_facture"("tenant_id");
CREATE INDEX "com_facture_tenant_id_exercice_comptable_statut_facture_idx" ON "com_facture"("tenant_id", "exercice_comptable", "statut_facture");
CREATE INDEX "com_facture_tenant_id_client_id_idx" ON "com_facture"("tenant_id", "client_id");
CREATE INDEX "com_facture_tenant_id_date_facture_idx" ON "com_facture"("tenant_id", "date_facture");
CREATE INDEX "com_facture_tenant_id_date_echeance_statut_reglement_idx" ON "com_facture"("tenant_id", "date_echeance", "statut_reglement");
CREATE INDEX "com_facture_tenant_id_commande_id_idx" ON "com_facture"("tenant_id", "commande_id");
CREATE UNIQUE INDEX "com_facture_tenant_id_reference_facture_key" ON "com_facture"("tenant_id", "reference_facture");

-- CreateIndex
CREATE INDEX "com_facture_ligne_tenant_id_facture_id_idx" ON "com_facture_ligne"("tenant_id", "facture_id");
CREATE INDEX "com_facture_ligne_tenant_id_article_id_idx" ON "com_facture_ligne"("tenant_id", "article_id");
CREATE INDEX "com_facture_ligne_tenant_id_commande_ligne_id_idx" ON "com_facture_ligne"("tenant_id", "commande_ligne_id");

-- CreateIndex
CREATE INDEX "com_echeancier_paiement_tenant_id_facture_id_idx" ON "com_echeancier_paiement"("tenant_id", "facture_id");
CREATE INDEX "com_echeancier_paiement_tenant_id_date_echeance_statut_idx" ON "com_echeancier_paiement"("tenant_id", "date_echeance", "statut");
CREATE UNIQUE INDEX "com_echeancier_paiement_tenant_id_facture_id_numero_tranche_key" ON "com_echeancier_paiement"("tenant_id", "facture_id", "numero_tranche");

-- AddForeignKey
ALTER TABLE "com_facture" ADD CONSTRAINT "com_facture_commande_id_fkey" FOREIGN KEY ("commande_id") REFERENCES "com_commande"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_facture" ADD CONSTRAINT "com_facture_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "ref_client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_facture" ADD CONSTRAINT "com_facture_secteur_zone_id_fkey" FOREIGN KEY ("secteur_zone_id") REFERENCES "ref_secteur_zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_facture" ADD CONSTRAINT "com_facture_modalite_paiement_id_fkey" FOREIGN KEY ("modalite_paiement_id") REFERENCES "ref_modalite_paiement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_facture" ADD CONSTRAINT "com_facture_formule_penalite_id_fkey" FOREIGN KEY ("formule_penalite_id") REFERENCES "ref_formule_penalite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_facture_ligne" ADD CONSTRAINT "com_facture_ligne_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "com_facture"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "com_facture_ligne" ADD CONSTRAINT "com_facture_ligne_commande_ligne_id_fkey" FOREIGN KEY ("commande_ligne_id") REFERENCES "com_commande_ligne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_facture_ligne" ADD CONSTRAINT "com_facture_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_facture_ligne" ADD CONSTRAINT "com_facture_ligne_tva_id_fkey" FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_echeancier_paiement" ADD CONSTRAINT "com_echeancier_paiement_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "com_facture"("id") ON DELETE CASCADE ON UPDATE CASCADE;
