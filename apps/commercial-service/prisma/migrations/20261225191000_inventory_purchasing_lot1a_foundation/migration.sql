-- Phase 2 Lot 1A: Additive migration for Suppliers, Warehouses, Stock Ledger & CUMP

-- CreateEnum
CREATE TYPE "StockManagementMode" AS ENUM ('NON_STOCKE', 'QUANTITE', 'SERIE');

-- CreateEnum
CREATE TYPE "NegativeStockPolicy" AS ENUM ('HERITE_TENANT', 'BLOQUE', 'ALERTE', 'AUTORISE');

-- CreateEnum
CREATE TYPE "WarehouseType" AS ENUM ('PRINCIPAL', 'SAV', 'DEMO', 'TRANSIT', 'AUTRE');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('ENTREE_ACHAT', 'SORTIE_VENTE', 'RETOUR_CLIENT', 'RETOUR_FOURNISSEUR', 'TRANSFERT_SORTIE', 'TRANSFERT_ENTREE', 'INVENTAIRE_PLUS', 'INVENTAIRE_MOINS', 'AJUSTEMENT_MANUEL');

-- CreateEnum
CREATE TYPE "StockMovementDirection" AS ENUM ('ENTREE', 'SORTIE');

-- CreateEnum
CREATE TYPE "StockSourceDocType" AS ENUM ('GOODS_RECEIPT', 'SUPPLIER_INVOICE', 'SUPPLIER_CREDIT_NOTE', 'DELIVERY_NOTE', 'INVOICE', 'CREDIT_NOTE', 'STOCK_TRANSFER', 'STOCK_INVENTORY', 'MANUAL_ADJUSTMENT');

-- CreateEnum
CREATE TYPE "SupplierCategory" AS ENUM ('LOCAL', 'ETRANGER', 'ETAT', 'AUTRE');

-- CreateEnum
CREATE TYPE "SupplierVatRegime" AS ENUM ('ASSUJETTI', 'NON_ASSUJETTI', 'SUSPENSION');

-- AlterTable (additive only, zero impact on existing rows)
ALTER TABLE "ref_article_service"
ADD COLUMN "mode_gestion_stock" "StockManagementMode" NOT NULL DEFAULT 'NON_STOCKE',
ADD COLUMN "politique_stock_negatif" "NegativeStockPolicy" NOT NULL DEFAULT 'HERITE_TENANT',
ADD COLUMN "seuil_alerte_stock" DECIMAL(12,3),
ADD COLUMN "stock_securite" DECIMAL(12,3);

-- CreateTable
CREATE TABLE "ref_fournisseur" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "raison_sociale" VARCHAR(200) NOT NULL,
    "matricule_fiscal" VARCHAR(30),
    "registre_rne" VARCHAR(40),
    "categorie_fournisseur" "SupplierCategory" NOT NULL DEFAULT 'LOCAL',
    "regime_tva" "SupplierVatRegime" NOT NULL DEFAULT 'ASSUJETTI',
    "delai_paiement_jours" INTEGER NOT NULL DEFAULT 30,
    "devise_defaut" CHAR(3) NOT NULL DEFAULT 'TND',
    "modalite_paiement_id" UUID,
    "email" VARCHAR(150),
    "telephone" VARCHAR(30),
    "adresse" TEXT,
    "ville" VARCHAR(100),
    "code_postal" VARCHAR(20),
    "pays" VARCHAR(80) DEFAULT 'Tunisie',
    "notes" TEXT,
    "contacts_json" JSONB NOT NULL DEFAULT '[]',
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_fournisseur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stk_depot" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "libelle_fr" VARCHAR(150) NOT NULL,
    "libelle_ar" VARCHAR(150),
    "adresse" TEXT,
    "type_depot" "WarehouseType" NOT NULL DEFAULT 'PRINCIPAL',
    "est_defaut" BOOLEAN NOT NULL DEFAULT false,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "stk_depot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stk_stock_depot" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "depot_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "qte_physique" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "qte_reservee" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "qte_disponible" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "cump_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "derniere_entree_at" TIMESTAMPTZ(6),
    "derniere_sortie_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "stk_stock_depot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stk_mouvement" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "depot_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "type_mouvement" "StockMovementType" NOT NULL,
    "sens" "StockMovementDirection" NOT NULL,
    "quantite" DECIMAL(12,3) NOT NULL,
    "cout_unitaire_tnd" DECIMAL(15,3) NOT NULL,
    "valeur_totale_tnd" DECIMAL(15,3) NOT NULL,
    "cump_apres_tnd" DECIMAL(15,3) NOT NULL,
    "stock_apres" DECIMAL(12,3) NOT NULL,
    "source_doc_type" "StockSourceDocType" NOT NULL,
    "source_doc_id" UUID,
    "source_doc_numero" VARCHAR(40),
    "motif" TEXT,
    "date_mouvement" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "stk_mouvement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ref_fournisseur_tenant_id_idx" ON "ref_fournisseur"("tenant_id");
CREATE INDEX "ref_fournisseur_tenant_id_matricule_fiscal_idx" ON "ref_fournisseur"("tenant_id", "matricule_fiscal");
CREATE INDEX "ref_fournisseur_tenant_id_categorie_fournisseur_idx" ON "ref_fournisseur"("tenant_id", "categorie_fournisseur");
CREATE INDEX "ref_fournisseur_tenant_id_statut_idx" ON "ref_fournisseur"("tenant_id", "statut");
CREATE UNIQUE INDEX "ref_fournisseur_tenant_id_code_key" ON "ref_fournisseur"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "stk_depot_tenant_id_idx" ON "stk_depot"("tenant_id");
CREATE INDEX "stk_depot_tenant_id_statut_idx" ON "stk_depot"("tenant_id", "statut");
CREATE INDEX "stk_depot_tenant_id_type_depot_idx" ON "stk_depot"("tenant_id", "type_depot");
CREATE UNIQUE INDEX "stk_depot_tenant_id_code_key" ON "stk_depot"("tenant_id", "code");
CREATE UNIQUE INDEX "uq_stk_depot_tenant_default" ON "stk_depot"("tenant_id") WHERE "est_defaut" = true;

-- CreateIndex
CREATE INDEX "stk_stock_depot_tenant_id_depot_id_idx" ON "stk_stock_depot"("tenant_id", "depot_id");
CREATE INDEX "stk_stock_depot_tenant_id_article_id_idx" ON "stk_stock_depot"("tenant_id", "article_id");
CREATE UNIQUE INDEX "stk_stock_depot_tenant_id_depot_id_article_id_key" ON "stk_stock_depot"("tenant_id", "depot_id", "article_id");

-- CreateIndex
CREATE INDEX "stk_mouvement_tenant_id_depot_id_article_id_date_mouvement_idx" ON "stk_mouvement"("tenant_id", "depot_id", "article_id", "date_mouvement");
CREATE INDEX "stk_mouvement_tenant_id_article_id_date_mouvement_idx" ON "stk_mouvement"("tenant_id", "article_id", "date_mouvement");
CREATE INDEX "stk_mouvement_tenant_id_source_doc_type_source_doc_id_idx" ON "stk_mouvement"("tenant_id", "source_doc_type", "source_doc_id");
CREATE INDEX "stk_mouvement_tenant_id_date_mouvement_idx" ON "stk_mouvement"("tenant_id", "date_mouvement");

-- AddForeignKey
ALTER TABLE "ref_fournisseur" ADD CONSTRAINT "ref_fournisseur_modalite_paiement_id_fkey" FOREIGN KEY ("modalite_paiement_id") REFERENCES "ref_modalite_paiement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stk_stock_depot" ADD CONSTRAINT "stk_stock_depot_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stk_stock_depot" ADD CONSTRAINT "stk_stock_depot_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stk_mouvement" ADD CONSTRAINT "stk_mouvement_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stk_mouvement" ADD CONSTRAINT "stk_mouvement_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Idempotent Backfill for existing tenants: STOCK_NEGATIF_AUTORISE, STOCK_RESERVATION_SUR_COMMANDE & DEP-PRINCIPAL
INSERT INTO "ref_parametre_general" (
    "id", "tenant_id", "code", "libelle_fr", "libelle_ar", "type_valeur",
    "valeur_numerique", "valeur_string", "modifiable", "description",
    "created_at", "created_by", "updated_at", "updated_by", "version_lock"
)
SELECT
    gen_random_uuid(),
    t.tenant_id,
    'STOCK_NEGATIF_AUTORISE',
    'Politique de stock négatif par défaut',
    'سياسة المخزون السالب الافتراضية',
    'STRING'::"GeneralParameterValueType",
    NULL,
    'BLOQUE',
    true,
    'Politique par défaut du tenant lorsqu''une sortie ferait passer le stock physique sous zéro : BLOQUE, ALERTE ou AUTORISE (surchargeable par article).',
    CURRENT_TIMESTAMP,
    '00000000-0000-4000-8000-000000000000'::uuid,
    CURRENT_TIMESTAMP,
    '00000000-0000-4000-8000-000000000000'::uuid,
    1
FROM (SELECT DISTINCT "tenant_id" FROM "ref_parametre_general") t
ON CONFLICT ("tenant_id", "code") DO NOTHING;

INSERT INTO "ref_parametre_general" (
    "id", "tenant_id", "code", "libelle_fr", "libelle_ar", "type_valeur",
    "valeur_numerique", "valeur_string", "modifiable", "description",
    "created_at", "created_by", "updated_at", "updated_by", "version_lock"
)
SELECT
    gen_random_uuid(),
    t.tenant_id,
    'STOCK_RESERVATION_SUR_COMMANDE',
    'Réservation de stock automatique sur Commande Client',
    'حجز المخزون تلقائياً عند طلب الحريف',
    'BOOLEAN'::"GeneralParameterValueType",
    NULL,
    'true',
    true,
    'Active la réservation automatique des quantités commandées sur les articles suivis en stock.',
    CURRENT_TIMESTAMP,
    '00000000-0000-4000-8000-000000000000'::uuid,
    CURRENT_TIMESTAMP,
    '00000000-0000-4000-8000-000000000000'::uuid,
    1
FROM (SELECT DISTINCT "tenant_id" FROM "ref_parametre_general") t
ON CONFLICT ("tenant_id", "code") DO NOTHING;

INSERT INTO "stk_depot" (
    "id", "tenant_id", "code", "libelle_fr", "libelle_ar", "adresse",
    "type_depot", "est_defaut", "statut",
    "created_at", "created_by", "updated_at", "updated_by", "version_lock"
)
SELECT
    gen_random_uuid(),
    t.tenant_id,
    'DEP-PRINCIPAL',
    'Dépôt Principal',
    'المستودع الرئيسي',
    NULL,
    'PRINCIPAL'::"WarehouseType",
    true,
    'ACTIF'::"ActiveStatus",
    CURRENT_TIMESTAMP,
    '00000000-0000-4000-8000-000000000000'::uuid,
    CURRENT_TIMESTAMP,
    '00000000-0000-4000-8000-000000000000'::uuid,
    1
FROM (SELECT DISTINCT "tenant_id" FROM "ref_parametre_general") t
WHERE NOT EXISTS (
    SELECT 1 FROM "stk_depot" d
    WHERE d."tenant_id" = t.tenant_id AND (d."est_defaut" = true OR d."code" = 'DEP-PRINCIPAL')
);
