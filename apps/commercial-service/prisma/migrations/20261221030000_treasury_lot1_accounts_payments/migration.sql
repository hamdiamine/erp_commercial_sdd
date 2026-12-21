-- AlterEnum
ALTER TYPE "SalesDocumentType" ADD VALUE IF NOT EXISTS 'PAYMENT';
ALTER TYPE "SalesDocumentType" ADD VALUE IF NOT EXISTS 'REMITTANCE';

-- CreateEnum
CREATE TYPE "TreasuryAccountType" AS ENUM ('CAISSE', 'BANQUE');

-- CreateEnum
CREATE TYPE "TreasuryMovementType" AS ENUM ('ENCAISSEMENT', 'REMISE_BANQUE', 'REJET_IMPAYE', 'APPOINT_ENTREE', 'RETRAIT_TRANSFERT', 'ECART_CAISSE');

-- CreateEnum
CREATE TYPE "TreasuryMovementDirection" AS ENUM ('ENTREE', 'SORTIE');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('BROUILLON', 'EN_PORTEFEUILLE', 'REMIS_EN_BANQUE', 'ENCAISSE', 'IMPAYE', 'ANNULE');

-- CreateEnum
CREATE TYPE "AllocationStatus" AS ENUM ('ACTIF', 'ANNULE');

-- CreateEnum
CREATE TYPE "WithholdingTaxBase" AS ENUM ('TTC', 'HT');

-- CreateEnum
CREATE TYPE "WithholdingCertStatus" AS ENUM ('EN_ATTENTE', 'RECU');

-- CreateTable
CREATE TABLE "ref_compte_tresorerie" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "libelle_fr" VARCHAR(150) NOT NULL,
    "libelle_ar" VARCHAR(150),
    "type_compte" "TreasuryAccountType" NOT NULL,
    "devise" CHAR(3) NOT NULL DEFAULT 'TND',
    "banque_nom" VARCHAR(120),
    "rib_iban" VARCHAR(34),
    "agence" VARCHAR(120),
    "solde_initial_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "solde_courant_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "gestion_session_requise" BOOLEAN NOT NULL DEFAULT false,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_compte_tresorerie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_reglement" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_reglement" VARCHAR(30) NOT NULL,
    "exercice_comptable" INTEGER NOT NULL,
    "client_id" UUID NOT NULL,
    "date_reglement" DATE NOT NULL,
    "mode_reglement" "PaymentMethod" NOT NULL,
    "compte_tresorerie_id" UUID,
    "session_caisse_id" UUID,
    "montant_encaisse_tnd" DECIMAL(15,3) NOT NULL,
    "montant_rs_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_total_tnd" DECIMAL(15,3) NOT NULL,
    "montant_lettre_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "solde_non_lettre_tnd" DECIMAL(15,3) NOT NULL,
    "reference_piece" VARCHAR(80),
    "banque_emettrice" VARCHAR(120),
    "tireur" VARCHAR(150),
    "date_echeance_piece" DATE,
    "statut" "PaymentStatus" NOT NULL,
    "alerte_plafond_especes" BOOLEAN NOT NULL DEFAULT false,
    "encours_libere_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "date_encaissement" DATE,
    "motif_rejet_id" UUID,
    "motif_rejet" TEXT,
    "date_rejet" DATE,
    "frais_rejet_tnd" DECIMAL(15,3),
    "notes" TEXT,
    "montant_lettres_fr" TEXT,
    "montant_lettres_ar" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "com_reglement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tres_mouvement_compte" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "compte_tresorerie_id" UUID NOT NULL,
    "session_caisse_id" UUID,
    "reglement_id" UUID,
    "bordereau_id" UUID,
    "type_mouvement" "TreasuryMovementType" NOT NULL,
    "sens" "TreasuryMovementDirection" NOT NULL,
    "montant_tnd" DECIMAL(15,3) NOT NULL,
    "solde_avant_tnd" DECIMAL(15,3) NOT NULL,
    "solde_apres_tnd" DECIMAL(15,3) NOT NULL,
    "date_mouvement" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reference_externe" VARCHAR(80),
    "motif" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "tres_mouvement_compte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_retenue_source" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reglement_id" UUID NOT NULL,
    "taux_rs_pct" DECIMAL(5,2) NOT NULL,
    "assiette_type" "WithholdingTaxBase" NOT NULL DEFAULT 'TTC',
    "montant_assiette_tnd" DECIMAL(15,3) NOT NULL,
    "montant_rs_tnd" DECIMAL(15,3) NOT NULL,
    "numero_certificat_rs" VARCHAR(80),
    "date_certificat_rs" DATE,
    "statut_certificat" "WithholdingCertStatus" NOT NULL DEFAULT 'EN_ATTENTE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "com_retenue_source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_reglement_lettrage" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reglement_id" UUID NOT NULL,
    "facture_id" UUID NOT NULL,
    "echeance_id" UUID,
    "montant_impute_tnd" DECIMAL(15,3) NOT NULL,
    "date_lettrage" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "statut" "AllocationStatus" NOT NULL DEFAULT 'ACTIF',
    "cancelled_at" TIMESTAMPTZ(6),
    "cancelled_by" UUID,
    "motif_annulation" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "com_reglement_lettrage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ref_compte_tresorerie_tenant_id_idx" ON "ref_compte_tresorerie"("tenant_id");
CREATE INDEX "ref_compte_tresorerie_tenant_id_type_compte_statut_idx" ON "ref_compte_tresorerie"("tenant_id", "type_compte", "statut");
CREATE UNIQUE INDEX "ref_compte_tresorerie_tenant_id_code_key" ON "ref_compte_tresorerie"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "com_reglement_tenant_id_idx" ON "com_reglement"("tenant_id");
CREATE INDEX "com_reglement_tenant_id_client_id_idx" ON "com_reglement"("tenant_id", "client_id");
CREATE INDEX "com_reglement_tenant_id_statut_idx" ON "com_reglement"("tenant_id", "statut");
CREATE INDEX "com_reglement_tenant_id_mode_reglement_date_echeance_piece_idx" ON "com_reglement"("tenant_id", "mode_reglement", "date_echeance_piece");
CREATE INDEX "com_reglement_tenant_id_date_reglement_idx" ON "com_reglement"("tenant_id", "date_reglement");
CREATE UNIQUE INDEX "com_reglement_tenant_id_numero_reglement_key" ON "com_reglement"("tenant_id", "numero_reglement");

-- CreateIndex
CREATE INDEX "tres_mouvement_compte_tenant_id_compte_tresorerie_id_date_m_idx" ON "tres_mouvement_compte"("tenant_id", "compte_tresorerie_id", "date_mouvement");
CREATE INDEX "tres_mouvement_compte_tenant_id_session_caisse_id_idx" ON "tres_mouvement_compte"("tenant_id", "session_caisse_id");
CREATE INDEX "tres_mouvement_compte_tenant_id_reglement_id_idx" ON "tres_mouvement_compte"("tenant_id", "reglement_id");

-- CreateIndex
CREATE UNIQUE INDEX "com_retenue_source_reglement_id_key" ON "com_retenue_source"("reglement_id");
CREATE INDEX "com_retenue_source_tenant_id_statut_certificat_idx" ON "com_retenue_source"("tenant_id", "statut_certificat");

-- CreateIndex
CREATE INDEX "com_reglement_lettrage_tenant_id_reglement_id_idx" ON "com_reglement_lettrage"("tenant_id", "reglement_id");
CREATE INDEX "com_reglement_lettrage_tenant_id_facture_id_idx" ON "com_reglement_lettrage"("tenant_id", "facture_id");
CREATE INDEX "com_reglement_lettrage_tenant_id_statut_idx" ON "com_reglement_lettrage"("tenant_id", "statut");

-- AddForeignKey
ALTER TABLE "com_reglement" ADD CONSTRAINT "com_reglement_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "ref_client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_reglement" ADD CONSTRAINT "com_reglement_compte_tresorerie_id_fkey" FOREIGN KEY ("compte_tresorerie_id") REFERENCES "ref_compte_tresorerie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_reglement" ADD CONSTRAINT "com_reglement_motif_rejet_id_fkey" FOREIGN KEY ("motif_rejet_id") REFERENCES "ref_motif_action"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tres_mouvement_compte" ADD CONSTRAINT "tres_mouvement_compte_compte_tresorerie_id_fkey" FOREIGN KEY ("compte_tresorerie_id") REFERENCES "ref_compte_tresorerie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tres_mouvement_compte" ADD CONSTRAINT "tres_mouvement_compte_reglement_id_fkey" FOREIGN KEY ("reglement_id") REFERENCES "com_reglement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_retenue_source" ADD CONSTRAINT "com_retenue_source_reglement_id_fkey" FOREIGN KEY ("reglement_id") REFERENCES "com_reglement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_reglement_lettrage" ADD CONSTRAINT "com_reglement_lettrage_reglement_id_fkey" FOREIGN KEY ("reglement_id") REFERENCES "com_reglement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_reglement_lettrage" ADD CONSTRAINT "com_reglement_lettrage_facture_id_fkey" FOREIGN KEY ("facture_id") REFERENCES "com_facture"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "com_reglement_lettrage" ADD CONSTRAINT "com_reglement_lettrage_echeance_id_fkey" FOREIGN KEY ("echeance_id") REFERENCES "com_echeancier_paiement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
