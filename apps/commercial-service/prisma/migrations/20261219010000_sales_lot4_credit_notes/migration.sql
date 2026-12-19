-- CreateEnum
CREATE TYPE "CreditNoteType" AS ENUM ('FULL', 'PARTIAL');

-- CreateEnum
CREATE TYPE "CreditNoteNature" AS ENUM ('QUANTITATIF', 'FINANCIER');

-- CreateEnum
CREATE TYPE "CreditNoteStatus" AS ENUM ('EN_COURS', 'EN_VALIDATION', 'VALIDEE', 'ANNULEE');

-- CreateTable
CREATE TABLE "com_avoir" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reference_avoir" VARCHAR(40) NOT NULL,
    "has_legal_number" BOOLEAN NOT NULL DEFAULT false,
    "exercice_comptable" INTEGER NOT NULL,
    "client_id" UUID NOT NULL,
    "type_avoir" "CreditNoteType" NOT NULL DEFAULT 'PARTIAL',
    "nature_avoir" "CreditNoteNature" NOT NULL DEFAULT 'QUANTITATIF',
    "date_avoir" DATE NOT NULL,
    "motif_id" UUID NOT NULL,
    "commentaire_motif" TEXT,
    "rembourser_timbre" BOOLEAN NOT NULL DEFAULT false,
    "accounting_sign" INTEGER NOT NULL DEFAULT -1,
    "montant_brut_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_remise" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_fodec" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_base_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva_suspendue" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "timbre_fiscal" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "vat_suspension_applied" BOOLEAN NOT NULL DEFAULT false,
    "vat_suspension_cert_snapshot" VARCHAR(80),
    "vat_suspension_po_snapshot" VARCHAR(80),
    "montant_lettres_fr" TEXT,
    "montant_lettres_ar" TEXT,
    "ventilation_tva_json" JSONB NOT NULL DEFAULT '[]',
    "client_snapshot_json" JSONB NOT NULL,
    "tenant_snapshot_json" JSONB,
    "notes" TEXT,
    "statut" "CreditNoteStatus" NOT NULL DEFAULT 'EN_COURS',
    "validated_by" UUID,
    "validated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "com_avoir_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_avoir_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "avoir_id" UUID NOT NULL,
    "ordre" INTEGER NOT NULL,
    "facture_id" UUID,
    "facture_ligne_id" UUID,
    "article_id" UUID,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "designation_complementaire" VARCHAR(300),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "quantite" DECIMAL(12,3) NOT NULL,
    "prix_unitaire_ht" DECIMAL(15,3) NOT NULL,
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

    CONSTRAINT "com_avoir_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_avoir_facture" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "avoir_id" UUID NOT NULL,
    "facture_id" UUID NOT NULL,
    "montant_impute_tnd" DECIMAL(15,3) NOT NULL,

    CONSTRAINT "com_avoir_facture_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "com_avoir_tenant_id_idx" ON "com_avoir"("tenant_id");

-- CreateIndex
CREATE INDEX "com_avoir_tenant_id_exercice_comptable_statut_idx" ON "com_avoir"("tenant_id", "exercice_comptable", "statut");

-- CreateIndex
CREATE INDEX "com_avoir_tenant_id_client_id_idx" ON "com_avoir"("tenant_id", "client_id");

-- CreateIndex
CREATE INDEX "com_avoir_tenant_id_date_avoir_idx" ON "com_avoir"("tenant_id", "date_avoir");

-- CreateIndex
CREATE INDEX "com_avoir_tenant_id_type_avoir_idx" ON "com_avoir"("tenant_id", "type_avoir");

-- CreateIndex
CREATE UNIQUE INDEX "com_avoir_tenant_id_reference_avoir_key" ON "com_avoir"("tenant_id", "reference_avoir");

-- CreateIndex
CREATE INDEX "com_avoir_ligne_tenant_id_avoir_id_idx" ON "com_avoir_ligne"("tenant_id", "avoir_id");

-- CreateIndex
CREATE INDEX "com_avoir_ligne_tenant_id_facture_id_idx" ON "com_avoir_ligne"("tenant_id", "facture_id");

-- CreateIndex
CREATE INDEX "com_avoir_ligne_tenant_id_facture_ligne_id_idx" ON "com_avoir_ligne"("tenant_id", "facture_ligne_id");

-- CreateIndex
CREATE INDEX "com_avoir_ligne_tenant_id_article_id_idx" ON "com_avoir_ligne"("tenant_id", "article_id");

-- CreateIndex
CREATE INDEX "com_avoir_facture_tenant_id_avoir_id_idx" ON "com_avoir_facture"("tenant_id", "avoir_id");

-- CreateIndex
CREATE INDEX "com_avoir_facture_tenant_id_facture_id_idx" ON "com_avoir_facture"("tenant_id", "facture_id");

-- CreateIndex
CREATE UNIQUE INDEX "com_avoir_facture_tenant_id_avoir_id_facture_id_key" ON "com_avoir_facture"("tenant_id", "avoir_id", "facture_id");

-- AddForeignKey
ALTER TABLE "com_avoir" ADD CONSTRAINT "com_avoir_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "ref_client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_avoir" ADD CONSTRAINT "com_avoir_motif_id_fkey" FOREIGN KEY ("motif_id") REFERENCES "ref_motif_action"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_avoir_ligne" ADD CONSTRAINT "com_avoir_ligne_avoir_id_fkey" FOREIGN KEY ("avoir_id") REFERENCES "com_avoir"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_avoir_ligne" ADD CONSTRAINT "com_avoir_ligne_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "com_facture"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_avoir_ligne" ADD CONSTRAINT "com_avoir_ligne_facture_ligne_id_fkey" FOREIGN KEY ("facture_ligne_id") REFERENCES "com_facture_ligne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_avoir_ligne" ADD CONSTRAINT "com_avoir_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_avoir_ligne" ADD CONSTRAINT "com_avoir_ligne_tva_id_fkey" FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_avoir_facture" ADD CONSTRAINT "com_avoir_facture_avoir_id_fkey" FOREIGN KEY ("avoir_id") REFERENCES "com_avoir"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_avoir_facture" ADD CONSTRAINT "com_avoir_facture_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "com_facture"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
