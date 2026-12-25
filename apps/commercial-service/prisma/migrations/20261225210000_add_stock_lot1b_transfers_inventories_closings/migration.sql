-- CreateEnum
CREATE TYPE "StockTransferStatus" AS ENUM ('BROUILLON', 'VALIDE', 'ANNULE');

-- CreateEnum
CREATE TYPE "StockInventoryScope" AS ENUM ('COMPLET', 'PARTIEL');

-- CreateEnum
CREATE TYPE "StockInventoryStatus" AS ENUM ('BROUILLON', 'EN_COURS', 'VALIDE', 'ANNULE');

-- AlterEnum
ALTER TYPE "SalesDocumentType" ADD VALUE IF NOT EXISTS 'STOCK_TRANSFER';
ALTER TYPE "SalesDocumentType" ADD VALUE IF NOT EXISTS 'STOCK_INVENTORY';

-- CreateTable
CREATE TABLE "stk_transfert" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_transfert" VARCHAR(40) NOT NULL,
    "has_legal_number" BOOLEAN NOT NULL DEFAULT false,
    "exercice_comptable" INTEGER NOT NULL,
    "depot_source_id" UUID NOT NULL,
    "depot_destination_id" UUID NOT NULL,
    "date_transfert" DATE NOT NULL,
    "statut" "StockTransferStatus" NOT NULL DEFAULT 'BROUILLON',
    "motif" TEXT,
    "notes" TEXT,
    "validated_at" TIMESTAMPTZ(6),
    "validated_by" UUID,
    "cancelled_at" TIMESTAMPTZ(6),
    "cancelled_by" UUID,
    "motif_annulation" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "stk_transfert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stk_transfert_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "transfert_id" UUID NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "article_id" UUID NOT NULL,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "quantite" DECIMAL(12,3) NOT NULL,
    "cout_unitaire_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "valeur_totale_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,

    CONSTRAINT "stk_transfert_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stk_inventaire" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_inventaire" VARCHAR(40) NOT NULL,
    "has_legal_number" BOOLEAN NOT NULL DEFAULT false,
    "exercice_comptable" INTEGER NOT NULL,
    "depot_id" UUID NOT NULL,
    "portee" "StockInventoryScope" NOT NULL DEFAULT 'COMPLET',
    "date_inventaire" DATE NOT NULL,
    "statut" "StockInventoryStatus" NOT NULL DEFAULT 'BROUILLON',
    "notes" TEXT,
    "validated_at" TIMESTAMPTZ(6),
    "validated_by" UUID,
    "cancelled_at" TIMESTAMPTZ(6),
    "cancelled_by" UUID,
    "motif_annulation" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "stk_inventaire_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stk_inventaire_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "inventaire_id" UUID NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "article_id" UUID NOT NULL,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "qte_theorique" DECIMAL(12,3) NOT NULL,
    "qte_comptee" DECIMAL(12,3),
    "ecart" DECIMAL(12,3),
    "cump_reference_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "cout_unitaire_tnd" DECIMAL(15,3),
    "valeur_ecart_tnd" DECIMAL(15,3),
    "motif_ecart" TEXT,

    CONSTRAINT "stk_inventaire_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stk_cloture_exercice" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "exercice" INTEGER NOT NULL,
    "date_cloture" DATE NOT NULL,
    "depot_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "qte_cloture" DECIMAL(12,3) NOT NULL,
    "cump_cloture_tnd" DECIMAL(15,3) NOT NULL,
    "valeur_cloture_tnd" DECIMAL(15,3) NOT NULL,
    "cloture_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cloture_by" UUID NOT NULL,

    CONSTRAINT "stk_cloture_exercice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stk_transfert_tenant_id_idx" ON "stk_transfert"("tenant_id");
CREATE INDEX "stk_transfert_tenant_id_statut_idx" ON "stk_transfert"("tenant_id", "statut");
CREATE INDEX "stk_transfert_tenant_id_depot_source_id_idx" ON "stk_transfert"("tenant_id", "depot_source_id");
CREATE INDEX "stk_transfert_tenant_id_depot_destination_id_idx" ON "stk_transfert"("tenant_id", "depot_destination_id");
CREATE INDEX "stk_transfert_tenant_id_date_transfert_idx" ON "stk_transfert"("tenant_id", "date_transfert");
CREATE UNIQUE INDEX "stk_transfert_tenant_id_numero_transfert_key" ON "stk_transfert"("tenant_id", "numero_transfert");

-- CreateIndex
CREATE INDEX "stk_transfert_ligne_tenant_id_transfert_id_idx" ON "stk_transfert_ligne"("tenant_id", "transfert_id");
CREATE INDEX "stk_transfert_ligne_tenant_id_article_id_idx" ON "stk_transfert_ligne"("tenant_id", "article_id");

-- CreateIndex
CREATE INDEX "stk_inventaire_tenant_id_idx" ON "stk_inventaire"("tenant_id");
CREATE INDEX "stk_inventaire_tenant_id_depot_id_statut_idx" ON "stk_inventaire"("tenant_id", "depot_id", "statut");
CREATE INDEX "stk_inventaire_tenant_id_date_inventaire_idx" ON "stk_inventaire"("tenant_id", "date_inventaire");
CREATE UNIQUE INDEX "stk_inventaire_tenant_id_numero_inventaire_key" ON "stk_inventaire"("tenant_id", "numero_inventaire");

-- CreateIndex
CREATE INDEX "stk_inventaire_ligne_tenant_id_inventaire_id_idx" ON "stk_inventaire_ligne"("tenant_id", "inventaire_id");
CREATE INDEX "stk_inventaire_ligne_tenant_id_article_id_idx" ON "stk_inventaire_ligne"("tenant_id", "article_id");
CREATE UNIQUE INDEX "stk_inventaire_ligne_tenant_id_inventaire_id_article_id_key" ON "stk_inventaire_ligne"("tenant_id", "inventaire_id", "article_id");

-- CreateIndex
CREATE INDEX "stk_cloture_exercice_tenant_id_exercice_idx" ON "stk_cloture_exercice"("tenant_id", "exercice");
CREATE INDEX "stk_cloture_exercice_tenant_id_depot_id_idx" ON "stk_cloture_exercice"("tenant_id", "depot_id");
CREATE INDEX "stk_cloture_exercice_tenant_id_article_id_idx" ON "stk_cloture_exercice"("tenant_id", "article_id");
CREATE UNIQUE INDEX "stk_cloture_exercice_tenant_id_exercice_depot_id_article_id_key" ON "stk_cloture_exercice"("tenant_id", "exercice", "depot_id", "article_id");

-- AddForeignKey
ALTER TABLE "stk_transfert" ADD CONSTRAINT "stk_transfert_depot_source_id_fkey" FOREIGN KEY ("depot_source_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stk_transfert" ADD CONSTRAINT "stk_transfert_depot_destination_id_fkey" FOREIGN KEY ("depot_destination_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stk_transfert_ligne" ADD CONSTRAINT "stk_transfert_ligne_transfert_id_fkey" FOREIGN KEY ("transfert_id") REFERENCES "stk_transfert"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stk_transfert_ligne" ADD CONSTRAINT "stk_transfert_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stk_inventaire" ADD CONSTRAINT "stk_inventaire_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stk_inventaire_ligne" ADD CONSTRAINT "stk_inventaire_ligne_inventaire_id_fkey" FOREIGN KEY ("inventaire_id") REFERENCES "stk_inventaire"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stk_inventaire_ligne" ADD CONSTRAINT "stk_inventaire_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stk_cloture_exercice" ADD CONSTRAINT "stk_cloture_exercice_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stk_cloture_exercice" ADD CONSTRAINT "stk_cloture_exercice_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
