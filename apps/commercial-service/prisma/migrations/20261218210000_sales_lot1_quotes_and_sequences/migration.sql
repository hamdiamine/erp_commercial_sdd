-- CreateEnum
CREATE TYPE "SalesDocumentType" AS ENUM ('QUOTE', 'ORDER', 'INVOICE', 'CREDIT_NOTE');

-- CreateEnum
CREATE TYPE "TariffSource" AS ENUM ('FICHE_CLIENT', 'FICHE_CATEGORIE', 'FICHE_GLOBAL', 'TARIF_ENTITE_CAT', 'TARIF_ENTITE', 'TARIF_CAT', 'TARIF_GLOBAL', 'MANUEL');

-- CreateEnum
CREATE TYPE "LineDiscountType" AS ENUM ('NONE', 'PERCENT', 'FIXED');

-- CreateEnum
CREATE TYPE "QuoteStatus" AS ENUM ('EN_COURS', 'EN_VALIDATION', 'VALIDE', 'REJETE', 'EXPIRE', 'CONVERTI');

-- CreateTable
CREATE TABLE "com_sequence_document" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "document_type" "SalesDocumentType" NOT NULL,
    "exercice" INTEGER NOT NULL,
    "dernier_numero" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "com_sequence_document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_devis" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_devis" VARCHAR(30) NOT NULL,
    "version_num" INTEGER NOT NULL DEFAULT 1,
    "parent_devis_id" UUID,
    "client_id" UUID NOT NULL,
    "date_devis" DATE NOT NULL,
    "duree_validite_jours" INTEGER NOT NULL DEFAULT 30,
    "date_expiration" DATE NOT NULL,
    "date_livraison_prevue" DATE NOT NULL,
    "modalite_paiement_id" UUID NOT NULL,
    "commercial_user_id" UUID NOT NULL,
    "convertir_fiche_tarif" BOOLEAN NOT NULL DEFAULT false,
    "fiche_tarif_generee_id" UUID,
    "statut" "QuoteStatus" NOT NULL DEFAULT 'EN_COURS',
    "alerte_encours" BOOLEAN NOT NULL DEFAULT false,
    "depassement_encours_tnd" DECIMAL(15,3),
    "motif_rejet_id" UUID,
    "commentaire_rejet" TEXT,
    "validated_by" UUID,
    "validated_at" TIMESTAMPTZ(6),
    "notes" TEXT,
    "total_brut_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_remise" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_net_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_fodec" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_base_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva_suspendue" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "vat_breakdown_json" JSONB NOT NULL DEFAULT '[]',
    "client_snapshot_json" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "com_devis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_devis_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "devis_id" UUID NOT NULL,
    "ordre" INTEGER NOT NULL,
    "article_id" UUID NOT NULL,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "designation_complementaire" VARCHAR(300),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "quantite" DECIMAL(12,3) NOT NULL,
    "prix_unitaire_ht" DECIMAL(15,3) NOT NULL,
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

    CONSTRAINT "com_devis_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "com_sequence_document_tenant_id_idx" ON "com_sequence_document"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "com_sequence_document_tenant_id_document_type_exercice_key" ON "com_sequence_document"("tenant_id", "document_type", "exercice");

-- CreateIndex
CREATE INDEX "com_devis_tenant_id_idx" ON "com_devis"("tenant_id");

-- CreateIndex
CREATE INDEX "com_devis_tenant_id_statut_idx" ON "com_devis"("tenant_id", "statut");

-- CreateIndex
CREATE INDEX "com_devis_tenant_id_client_id_idx" ON "com_devis"("tenant_id", "client_id");

-- CreateIndex
CREATE INDEX "com_devis_tenant_id_date_devis_idx" ON "com_devis"("tenant_id", "date_devis");

-- CreateIndex
CREATE INDEX "com_devis_tenant_id_date_expiration_statut_idx" ON "com_devis"("tenant_id", "date_expiration", "statut");

-- CreateIndex
CREATE UNIQUE INDEX "com_devis_tenant_id_numero_devis_version_num_key" ON "com_devis"("tenant_id", "numero_devis", "version_num");

-- CreateIndex
CREATE INDEX "com_devis_ligne_tenant_id_devis_id_idx" ON "com_devis_ligne"("tenant_id", "devis_id");

-- CreateIndex
CREATE INDEX "com_devis_ligne_tenant_id_article_id_idx" ON "com_devis_ligne"("tenant_id", "article_id");

-- AddForeignKey
ALTER TABLE "com_devis" ADD CONSTRAINT "com_devis_parent_devis_id_fkey" FOREIGN KEY ("parent_devis_id") REFERENCES "com_devis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_devis" ADD CONSTRAINT "com_devis_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "ref_client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_devis" ADD CONSTRAINT "com_devis_modalite_paiement_id_fkey" FOREIGN KEY ("modalite_paiement_id") REFERENCES "ref_modalite_paiement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_devis" ADD CONSTRAINT "com_devis_fiche_tarif_generee_id_fkey" FOREIGN KEY ("fiche_tarif_generee_id") REFERENCES "ref_fiche_tarif"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_devis" ADD CONSTRAINT "com_devis_motif_rejet_id_fkey" FOREIGN KEY ("motif_rejet_id") REFERENCES "ref_motif_action"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_devis_ligne" ADD CONSTRAINT "com_devis_ligne_devis_id_fkey" FOREIGN KEY ("devis_id") REFERENCES "com_devis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_devis_ligne" ADD CONSTRAINT "com_devis_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_devis_ligne" ADD CONSTRAINT "com_devis_ligne_tva_id_fkey" FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
