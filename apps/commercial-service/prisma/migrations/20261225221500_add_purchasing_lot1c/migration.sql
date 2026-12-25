-- CreateEnum
CREATE TYPE "PurchaseOrderStatus" AS ENUM ('BROUILLON', 'VALIDE', 'RECUE_PARTIELLEMENT', 'RECUE', 'SOLDEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "GoodsReceiptStatus" AS ENUM ('BROUILLON', 'VALIDE', 'FACTURE_PARTIELLEMENT', 'FACTURE', 'ANNULE');

-- CreateEnum
CREATE TYPE "SupplierInvoiceStatus" AS ENUM ('BROUILLON', 'VALIDEE', 'PARTIELLEMENT_REGLEE', 'REGLEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "SupplierCreditNoteStatus" AS ENUM ('BROUILLON', 'VALIDEE', 'ANNULEE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SalesDocumentType" ADD VALUE 'PURCHASE_ORDER';
ALTER TYPE "SalesDocumentType" ADD VALUE 'GOODS_RECEIPT';
ALTER TYPE "SalesDocumentType" ADD VALUE 'SUPPLIER_INVOICE';
ALTER TYPE "SalesDocumentType" ADD VALUE 'SUPPLIER_CREDIT_NOTE';

-- CreateTable
CREATE TABLE "ach_commande" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_commande" VARCHAR(40) NOT NULL,
    "exercice_comptable" INTEGER NOT NULL,
    "fournisseur_id" UUID NOT NULL,
    "depot_id" UUID,
    "date_commande" DATE NOT NULL,
    "date_livraison_prevue" DATE,
    "reference_devis_fournisseur" VARCHAR(80),
    "vat_suspension_applied" BOOLEAN NOT NULL DEFAULT false,
    "vat_suspension_cert_number" VARCHAR(80),
    "vat_suspension_po_ref" VARCHAR(80),
    "statut" "PurchaseOrderStatus" NOT NULL DEFAULT 'BROUILLON',
    "total_brut_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_remise" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_net_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_fodec" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_base_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva_suspendue" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "vat_breakdown_json" JSONB NOT NULL DEFAULT '[]',
    "fournisseur_snapshot_json" JSONB NOT NULL DEFAULT '{}',
    "notes" TEXT,
    "validated_by" UUID,
    "validated_at" TIMESTAMPTZ(6),
    "motif_cloture_annul" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ach_commande_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ach_commande_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "commande_id" UUID NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "article_id" UUID,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "qte_commandee" DECIMAL(12,3) NOT NULL,
    "qte_recue" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "qte_facturee" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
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

    CONSTRAINT "ach_commande_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ach_bon_reception" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_br" VARCHAR(40) NOT NULL,
    "has_legal_number" BOOLEAN NOT NULL DEFAULT false,
    "exercice_comptable" INTEGER NOT NULL,
    "commande_id" UUID,
    "fournisseur_id" UUID NOT NULL,
    "depot_id" UUID NOT NULL,
    "date_reception" DATE NOT NULL,
    "reference_bl_fournisseur" VARCHAR(80),
    "vat_suspension_applied" BOOLEAN NOT NULL DEFAULT false,
    "vat_suspension_cert_number" VARCHAR(80),
    "vat_suspension_po_ref" VARCHAR(80),
    "statut" "GoodsReceiptStatus" NOT NULL DEFAULT 'BROUILLON',
    "stock_mouvement_genere" BOOLEAN NOT NULL DEFAULT false,
    "total_brut_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_remise" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_net_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_fodec" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_base_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva_suspendue" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "vat_breakdown_json" JSONB NOT NULL DEFAULT '[]',
    "fournisseur_snapshot_json" JSONB NOT NULL DEFAULT '{}',
    "notes" TEXT,
    "validated_by" UUID,
    "validated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ach_bon_reception_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ach_bon_reception_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bon_reception_id" UUID NOT NULL,
    "commande_ligne_id" UUID,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "article_id" UUID,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "qte_recue" DECIMAL(12,3) NOT NULL,
    "qte_facturee" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "prix_unitaire_ht" DECIMAL(15,3) NOT NULL,
    "discount_type" "LineDiscountType" NOT NULL DEFAULT 'PERCENT',
    "taux_remise_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "remise_fixe_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "cout_unitaire_net_ht_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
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

    CONSTRAINT "ach_bon_reception_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ach_facture" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_interne" VARCHAR(40) NOT NULL,
    "has_legal_number" BOOLEAN NOT NULL DEFAULT false,
    "numero_facture_fournisseur" VARCHAR(60) NOT NULL,
    "exercice_comptable" INTEGER NOT NULL,
    "commande_id" UUID,
    "fournisseur_id" UUID NOT NULL,
    "depot_id" UUID,
    "date_facture" DATE NOT NULL,
    "date_echeance" DATE NOT NULL,
    "statut" "SupplierInvoiceStatus" NOT NULL DEFAULT 'BROUILLON',
    "stock_mouvement_genere" BOOLEAN NOT NULL DEFAULT false,
    "vat_suspension_applied" BOOLEAN NOT NULL DEFAULT false,
    "vat_suspension_cert_number" VARCHAR(80),
    "vat_suspension_po_ref" VARCHAR(80),
    "timbre_fiscal_applique" BOOLEAN NOT NULL DEFAULT true,
    "timbre_fiscal" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_brut_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_remise" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_fodec" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_base_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva_suspendue" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "net_a_payer_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "reliquat_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "devise" CHAR(3) NOT NULL DEFAULT 'TND',
    "ventilation_tva_json" JSONB NOT NULL DEFAULT '[]',
    "fournisseur_snapshot_json" JSONB NOT NULL DEFAULT '{}',
    "notes" TEXT,
    "validated_by" UUID,
    "validated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ach_facture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ach_facture_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "facture_id" UUID NOT NULL,
    "commande_ligne_id" UUID,
    "br_ligne_id" UUID,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "article_id" UUID,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "quantite" DECIMAL(12,3) NOT NULL,
    "prix_unitaire_ht" DECIMAL(15,3) NOT NULL,
    "discount_type" "LineDiscountType" NOT NULL DEFAULT 'PERCENT',
    "taux_remise_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "remise_fixe_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "cout_unitaire_net_ht_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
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

    CONSTRAINT "ach_facture_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ach_facture_br" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "facture_id" UUID NOT NULL,
    "bon_reception_id" UUID NOT NULL,

    CONSTRAINT "ach_facture_br_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ach_avoir" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_interne" VARCHAR(40) NOT NULL,
    "has_legal_number" BOOLEAN NOT NULL DEFAULT false,
    "numero_avoir_fournisseur" VARCHAR(60),
    "exercice_comptable" INTEGER NOT NULL,
    "fournisseur_id" UUID NOT NULL,
    "facture_origine_id" UUID,
    "date_avoir" DATE NOT NULL,
    "motif" TEXT NOT NULL,
    "retour_stock" BOOLEAN NOT NULL DEFAULT false,
    "depot_id" UUID,
    "stock_mouvement_genere" BOOLEAN NOT NULL DEFAULT false,
    "rembourser_timbre" BOOLEAN NOT NULL DEFAULT false,
    "accounting_sign" INTEGER NOT NULL DEFAULT -1,
    "vat_suspension_applied" BOOLEAN NOT NULL DEFAULT false,
    "vat_suspension_cert_number" VARCHAR(80),
    "vat_suspension_po_ref" VARCHAR(80),
    "montant_brut_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_remise" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_fodec" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_base_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_tva" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "total_tva_suspendue" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "timbre_fiscal" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_ttc" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "ventilation_tva_json" JSONB NOT NULL DEFAULT '[]',
    "fournisseur_snapshot_json" JSONB NOT NULL DEFAULT '{}',
    "statut" "SupplierCreditNoteStatus" NOT NULL DEFAULT 'BROUILLON',
    "validated_by" UUID,
    "validated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ach_avoir_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ach_avoir_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "avoir_id" UUID NOT NULL,
    "facture_ligne_id" UUID,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "article_id" UUID,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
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

    CONSTRAINT "ach_avoir_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ach_commande_tenant_id_idx" ON "ach_commande"("tenant_id");

-- CreateIndex
CREATE INDEX "ach_commande_tenant_id_fournisseur_id_idx" ON "ach_commande"("tenant_id", "fournisseur_id");

-- CreateIndex
CREATE INDEX "ach_commande_tenant_id_statut_idx" ON "ach_commande"("tenant_id", "statut");

-- CreateIndex
CREATE INDEX "ach_commande_tenant_id_date_commande_idx" ON "ach_commande"("tenant_id", "date_commande");

-- CreateIndex
CREATE UNIQUE INDEX "ach_commande_tenant_id_numero_commande_key" ON "ach_commande"("tenant_id", "numero_commande");

-- CreateIndex
CREATE INDEX "ach_commande_ligne_tenant_id_commande_id_idx" ON "ach_commande_ligne"("tenant_id", "commande_id");

-- CreateIndex
CREATE INDEX "ach_commande_ligne_tenant_id_article_id_idx" ON "ach_commande_ligne"("tenant_id", "article_id");

-- CreateIndex
CREATE INDEX "ach_bon_reception_tenant_id_idx" ON "ach_bon_reception"("tenant_id");

-- CreateIndex
CREATE INDEX "ach_bon_reception_tenant_id_fournisseur_id_idx" ON "ach_bon_reception"("tenant_id", "fournisseur_id");

-- CreateIndex
CREATE INDEX "ach_bon_reception_tenant_id_commande_id_idx" ON "ach_bon_reception"("tenant_id", "commande_id");

-- CreateIndex
CREATE INDEX "ach_bon_reception_tenant_id_depot_id_idx" ON "ach_bon_reception"("tenant_id", "depot_id");

-- CreateIndex
CREATE INDEX "ach_bon_reception_tenant_id_statut_idx" ON "ach_bon_reception"("tenant_id", "statut");

-- CreateIndex
CREATE INDEX "ach_bon_reception_tenant_id_date_reception_idx" ON "ach_bon_reception"("tenant_id", "date_reception");

-- CreateIndex
CREATE UNIQUE INDEX "ach_bon_reception_tenant_id_numero_br_key" ON "ach_bon_reception"("tenant_id", "numero_br");

-- CreateIndex
CREATE INDEX "ach_bon_reception_ligne_tenant_id_bon_reception_id_idx" ON "ach_bon_reception_ligne"("tenant_id", "bon_reception_id");

-- CreateIndex
CREATE INDEX "ach_bon_reception_ligne_tenant_id_commande_ligne_id_idx" ON "ach_bon_reception_ligne"("tenant_id", "commande_ligne_id");

-- CreateIndex
CREATE INDEX "ach_bon_reception_ligne_tenant_id_article_id_idx" ON "ach_bon_reception_ligne"("tenant_id", "article_id");

-- CreateIndex
CREATE INDEX "ach_facture_tenant_id_idx" ON "ach_facture"("tenant_id");

-- CreateIndex
CREATE INDEX "ach_facture_tenant_id_fournisseur_id_idx" ON "ach_facture"("tenant_id", "fournisseur_id");

-- CreateIndex
CREATE INDEX "ach_facture_tenant_id_fournisseur_id_numero_facture_fournis_idx" ON "ach_facture"("tenant_id", "fournisseur_id", "numero_facture_fournisseur");

-- CreateIndex
CREATE INDEX "ach_facture_tenant_id_commande_id_idx" ON "ach_facture"("tenant_id", "commande_id");

-- CreateIndex
CREATE INDEX "ach_facture_tenant_id_statut_idx" ON "ach_facture"("tenant_id", "statut");

-- CreateIndex
CREATE INDEX "ach_facture_tenant_id_date_facture_idx" ON "ach_facture"("tenant_id", "date_facture");

-- CreateIndex
CREATE UNIQUE INDEX "ach_facture_tenant_id_numero_interne_key" ON "ach_facture"("tenant_id", "numero_interne");

-- CreateIndex
CREATE INDEX "ach_facture_ligne_tenant_id_facture_id_idx" ON "ach_facture_ligne"("tenant_id", "facture_id");

-- CreateIndex
CREATE INDEX "ach_facture_ligne_tenant_id_commande_ligne_id_idx" ON "ach_facture_ligne"("tenant_id", "commande_ligne_id");

-- CreateIndex
CREATE INDEX "ach_facture_ligne_tenant_id_br_ligne_id_idx" ON "ach_facture_ligne"("tenant_id", "br_ligne_id");

-- CreateIndex
CREATE INDEX "ach_facture_ligne_tenant_id_article_id_idx" ON "ach_facture_ligne"("tenant_id", "article_id");

-- CreateIndex
CREATE INDEX "ach_facture_br_tenant_id_facture_id_idx" ON "ach_facture_br"("tenant_id", "facture_id");

-- CreateIndex
CREATE INDEX "ach_facture_br_tenant_id_bon_reception_id_idx" ON "ach_facture_br"("tenant_id", "bon_reception_id");

-- CreateIndex
CREATE UNIQUE INDEX "ach_facture_br_tenant_id_facture_id_bon_reception_id_key" ON "ach_facture_br"("tenant_id", "facture_id", "bon_reception_id");

-- CreateIndex
CREATE INDEX "ach_avoir_tenant_id_idx" ON "ach_avoir"("tenant_id");

-- CreateIndex
CREATE INDEX "ach_avoir_tenant_id_fournisseur_id_idx" ON "ach_avoir"("tenant_id", "fournisseur_id");

-- CreateIndex
CREATE INDEX "ach_avoir_tenant_id_facture_origine_id_idx" ON "ach_avoir"("tenant_id", "facture_origine_id");

-- CreateIndex
CREATE INDEX "ach_avoir_tenant_id_statut_idx" ON "ach_avoir"("tenant_id", "statut");

-- CreateIndex
CREATE INDEX "ach_avoir_tenant_id_date_avoir_idx" ON "ach_avoir"("tenant_id", "date_avoir");

-- CreateIndex
CREATE UNIQUE INDEX "ach_avoir_tenant_id_numero_interne_key" ON "ach_avoir"("tenant_id", "numero_interne");

-- CreateIndex
CREATE INDEX "ach_avoir_ligne_tenant_id_avoir_id_idx" ON "ach_avoir_ligne"("tenant_id", "avoir_id");

-- CreateIndex
CREATE INDEX "ach_avoir_ligne_tenant_id_facture_ligne_id_idx" ON "ach_avoir_ligne"("tenant_id", "facture_ligne_id");

-- CreateIndex
CREATE INDEX "ach_avoir_ligne_tenant_id_article_id_idx" ON "ach_avoir_ligne"("tenant_id", "article_id");

-- AddForeignKey
ALTER TABLE "ach_commande" ADD CONSTRAINT "ach_commande_fournisseur_id_fkey" FOREIGN KEY ("fournisseur_id") REFERENCES "ref_fournisseur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_commande" ADD CONSTRAINT "ach_commande_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_commande_ligne" ADD CONSTRAINT "ach_commande_ligne_commande_id_fkey" FOREIGN KEY ("commande_id") REFERENCES "ach_commande"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_commande_ligne" ADD CONSTRAINT "ach_commande_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_commande_ligne" ADD CONSTRAINT "ach_commande_ligne_tva_id_fkey" FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_bon_reception" ADD CONSTRAINT "ach_bon_reception_commande_id_fkey" FOREIGN KEY ("commande_id") REFERENCES "ach_commande"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_bon_reception" ADD CONSTRAINT "ach_bon_reception_fournisseur_id_fkey" FOREIGN KEY ("fournisseur_id") REFERENCES "ref_fournisseur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_bon_reception" ADD CONSTRAINT "ach_bon_reception_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_bon_reception_ligne" ADD CONSTRAINT "ach_bon_reception_ligne_bon_reception_id_fkey" FOREIGN KEY ("bon_reception_id") REFERENCES "ach_bon_reception"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_bon_reception_ligne" ADD CONSTRAINT "ach_bon_reception_ligne_commande_ligne_id_fkey" FOREIGN KEY ("commande_ligne_id") REFERENCES "ach_commande_ligne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_bon_reception_ligne" ADD CONSTRAINT "ach_bon_reception_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_bon_reception_ligne" ADD CONSTRAINT "ach_bon_reception_ligne_tva_id_fkey" FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture" ADD CONSTRAINT "ach_facture_commande_id_fkey" FOREIGN KEY ("commande_id") REFERENCES "ach_commande"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture" ADD CONSTRAINT "ach_facture_fournisseur_id_fkey" FOREIGN KEY ("fournisseur_id") REFERENCES "ref_fournisseur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture" ADD CONSTRAINT "ach_facture_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture_ligne" ADD CONSTRAINT "ach_facture_ligne_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "ach_facture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture_ligne" ADD CONSTRAINT "ach_facture_ligne_commande_ligne_id_fkey" FOREIGN KEY ("commande_ligne_id") REFERENCES "ach_commande_ligne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture_ligne" ADD CONSTRAINT "ach_facture_ligne_br_ligne_id_fkey" FOREIGN KEY ("br_ligne_id") REFERENCES "ach_bon_reception_ligne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture_ligne" ADD CONSTRAINT "ach_facture_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture_ligne" ADD CONSTRAINT "ach_facture_ligne_tva_id_fkey" FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture_br" ADD CONSTRAINT "ach_facture_br_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "ach_facture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_facture_br" ADD CONSTRAINT "ach_facture_br_bon_reception_id_fkey" FOREIGN KEY ("bon_reception_id") REFERENCES "ach_bon_reception"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_avoir" ADD CONSTRAINT "ach_avoir_fournisseur_id_fkey" FOREIGN KEY ("fournisseur_id") REFERENCES "ref_fournisseur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_avoir" ADD CONSTRAINT "ach_avoir_facture_origine_id_fkey" FOREIGN KEY ("facture_origine_id") REFERENCES "ach_facture"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_avoir" ADD CONSTRAINT "ach_avoir_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_avoir_ligne" ADD CONSTRAINT "ach_avoir_ligne_avoir_id_fkey" FOREIGN KEY ("avoir_id") REFERENCES "ach_avoir"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_avoir_ligne" ADD CONSTRAINT "ach_avoir_ligne_facture_ligne_id_fkey" FOREIGN KEY ("facture_ligne_id") REFERENCES "ach_facture_ligne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_avoir_ligne" ADD CONSTRAINT "ach_avoir_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ach_avoir_ligne" ADD CONSTRAINT "ach_avoir_ligne_tva_id_fkey" FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Partial Unique Indexes (RG-FA-01 & RG-AVF-01)
CREATE UNIQUE INDEX "uq_ach_facture_num_fournisseur_actif"
  ON "ach_facture" ("tenant_id", "fournisseur_id", "numero_facture_fournisseur")
  WHERE "statut" != 'ANNULEE';

CREATE UNIQUE INDEX "uq_ach_avoir_num_fournisseur_actif"
  ON "ach_avoir" ("tenant_id", "fournisseur_id", "numero_avoir_fournisseur")
  WHERE "statut" != 'ANNULEE' AND "numero_avoir_fournisseur" IS NOT NULL;

