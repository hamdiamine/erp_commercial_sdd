-- AlterEnum
ALTER TYPE "SalesDocumentType" ADD VALUE IF NOT EXISTS 'DELIVERY_NOTE';

-- CreateEnum
CREATE TYPE "DeliveryNoteType" AS ENUM ('BON_LIVRAISON', 'PV_RECEPTION');

-- CreateEnum
CREATE TYPE "DeliveryNoteStatus" AS ENUM ('BROUILLON', 'VALIDE', 'FACTURE_PARTIELLEMENT', 'FACTURE', 'ANNULE');

-- AlterTable
ALTER TABLE "com_facture_ligne" ADD COLUMN "bl_ligne_id" UUID;

-- CreateTable
CREATE TABLE "com_bon_livraison" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_bl" VARCHAR(40) NOT NULL,
    "has_legal_number" BOOLEAN NOT NULL DEFAULT false,
    "exercice_comptable" INTEGER NOT NULL,
    "type_document" "DeliveryNoteType" NOT NULL DEFAULT 'BON_LIVRAISON',
    "commande_id" UUID,
    "client_id" UUID NOT NULL,
    "secteur_zone_id" UUID NOT NULL,
    "date_livraison" DATE NOT NULL,
    "adresse_livraison" TEXT,
    "transporteur" VARCHAR(150),
    "immatriculation_vehicule" VARCHAR(40),
    "nom_chauffeur" VARCHAR(120),
    "observations" TEXT,
    "imprimer_valorise" BOOLEAN NOT NULL DEFAULT false,
    "statut" "DeliveryNoteStatus" NOT NULL DEFAULT 'BROUILLON',
    "validated_by" UUID,
    "validated_at" TIMESTAMPTZ(6),
    "motif_annulation" TEXT,
    "cancelled_by" UUID,
    "cancelled_at" TIMESTAMPTZ(6),
    "montant_brut_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_remise" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_fodec" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_base_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva_suspendue" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "ventilation_tva_json" JSONB NOT NULL DEFAULT '[]',
    "client_snapshot_json" JSONB NOT NULL,
    "tenant_snapshot_json" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "com_bon_livraison_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_bon_livraison_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bon_livraison_id" UUID NOT NULL,
    "commande_ligne_id" UUID,
    "ordre" INTEGER NOT NULL,
    "article_id" UUID NOT NULL,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "designation_complementaire" VARCHAR(300),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "qte_livree" DECIMAL(12,3) NOT NULL,
    "qte_facturee" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "prix_unitaire_ht" DECIMAL(15,3) NOT NULL,
    "tarif_source" "TariffSource" NOT NULL,
    "tarif_source_id" UUID,
    "discount_type" "LineDiscountType" NOT NULL DEFAULT 'PERCENT',
    "taux_remise_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "remise_fixe_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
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
    "numero_serie_lot" VARCHAR(100),

    CONSTRAINT "com_bon_livraison_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_facture_bl" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "facture_id" UUID NOT NULL,
    "bon_livraison_id" UUID NOT NULL,

    CONSTRAINT "com_facture_bl_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "com_facture_ligne_tenant_id_bl_ligne_id_idx" ON "com_facture_ligne"("tenant_id", "bl_ligne_id");

-- CreateIndex
CREATE INDEX "com_bon_livraison_tenant_id_idx" ON "com_bon_livraison"("tenant_id");

-- CreateIndex
CREATE INDEX "com_bon_livraison_tenant_id_exercice_comptable_statut_idx" ON "com_bon_livraison"("tenant_id", "exercice_comptable", "statut");

-- CreateIndex
CREATE INDEX "com_bon_livraison_tenant_id_client_id_idx" ON "com_bon_livraison"("tenant_id", "client_id");

-- CreateIndex
CREATE INDEX "com_bon_livraison_tenant_id_commande_id_idx" ON "com_bon_livraison"("tenant_id", "commande_id");

-- CreateIndex
CREATE INDEX "com_bon_livraison_tenant_id_date_livraison_idx" ON "com_bon_livraison"("tenant_id", "date_livraison");

-- CreateIndex
CREATE INDEX "com_bon_livraison_tenant_id_type_document_idx" ON "com_bon_livraison"("tenant_id", "type_document");

-- CreateIndex
CREATE UNIQUE INDEX "com_bon_livraison_tenant_id_numero_bl_key" ON "com_bon_livraison"("tenant_id", "numero_bl");

-- CreateIndex
CREATE INDEX "com_bon_livraison_ligne_tenant_id_bon_livraison_id_idx" ON "com_bon_livraison_ligne"("tenant_id", "bon_livraison_id");

-- CreateIndex
CREATE INDEX "com_bon_livraison_ligne_tenant_id_commande_ligne_id_idx" ON "com_bon_livraison_ligne"("tenant_id", "commande_ligne_id");

-- CreateIndex
CREATE INDEX "com_bon_livraison_ligne_tenant_id_article_id_idx" ON "com_bon_livraison_ligne"("tenant_id", "article_id");

-- CreateIndex
CREATE INDEX "com_facture_bl_tenant_id_facture_id_idx" ON "com_facture_bl"("tenant_id", "facture_id");

-- CreateIndex
CREATE INDEX "com_facture_bl_tenant_id_bon_livraison_id_idx" ON "com_facture_bl"("tenant_id", "bon_livraison_id");

-- CreateIndex
CREATE UNIQUE INDEX "com_facture_bl_tenant_id_facture_id_bon_livraison_id_key" ON "com_facture_bl"("tenant_id", "facture_id", "bon_livraison_id");

-- AddForeignKey
ALTER TABLE "com_facture_ligne" ADD CONSTRAINT "com_facture_ligne_bl_ligne_id_fkey" FOREIGN KEY ("bl_ligne_id") REFERENCES "com_bon_livraison_ligne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_bon_livraison" ADD CONSTRAINT "com_bon_livraison_commande_id_fkey" FOREIGN KEY ("commande_id") REFERENCES "com_commande"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_bon_livraison" ADD CONSTRAINT "com_bon_livraison_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "ref_client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_bon_livraison" ADD CONSTRAINT "com_bon_livraison_secteur_zone_id_fkey" FOREIGN KEY ("secteur_zone_id") REFERENCES "ref_secteur_zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_bon_livraison_ligne" ADD CONSTRAINT "com_bon_livraison_ligne_bon_livraison_id_fkey" FOREIGN KEY ("bon_livraison_id") REFERENCES "com_bon_livraison"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_bon_livraison_ligne" ADD CONSTRAINT "com_bon_livraison_ligne_commande_ligne_id_fkey" FOREIGN KEY ("commande_ligne_id") REFERENCES "com_commande_ligne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_bon_livraison_ligne" ADD CONSTRAINT "com_bon_livraison_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_bon_livraison_ligne" ADD CONSTRAINT "com_bon_livraison_ligne_tva_id_fkey" FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_facture_bl" ADD CONSTRAINT "com_facture_bl_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "com_facture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_facture_bl" ADD CONSTRAINT "com_facture_bl_bon_livraison_id_fkey" FOREIGN KEY ("bon_livraison_id") REFERENCES "com_bon_livraison"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
