-- CreateEnum
CREATE TYPE "UnpaidHandlingPolicy" AS ENUM ('SUIVI_PIECE', 'REOUVERTURE_FACTURE');

-- CreateEnum
CREATE TYPE "RemittanceType" AS ENUM ('CHEQUE', 'EFFET_ENCAISSEMENT', 'EFFET_ESCOMPTE');

-- CreateEnum
CREATE TYPE "RemittanceStatus" AS ENUM ('BROUILLON', 'REMIS', 'CLOTURE');

-- CreateEnum
CREATE TYPE "RemittanceLineStatus" AS ENUM ('EN_ATTENTE', 'ENCAISSE', 'IMPAYE');

-- AlterEnum
ALTER TYPE "PaymentStatus" ADD VALUE 'REGULARISE';

-- AlterEnum
ALTER TYPE "TreasuryMovementType" ADD VALUE 'FRAIS_BANCAIRES';

-- AlterEnum
ALTER TYPE "WithholdingCertStatus" ADD VALUE 'ANNULE';

-- Safe 3-step backfill for frais_rejet_tnd before NOT NULL
UPDATE "com_reglement" SET "frais_rejet_tnd" = 0.000 WHERE "frais_rejet_tnd" IS NULL;

-- AlterTable
ALTER TABLE "com_reglement"
ADD COLUMN     "nb_rejets" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "politique_impaye_appliquee" "UnpaidHandlingPolicy",
ADD COLUMN     "reliquat_impaye_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
ALTER COLUMN   "frais_rejet_tnd" SET DEFAULT 0.000,
ALTER COLUMN   "frais_rejet_tnd" SET NOT NULL;

-- AlterTable
ALTER TABLE "com_retenue_source"
ADD COLUMN     "cancelled_at" TIMESTAMPTZ(6),
ADD COLUMN     "cancelled_by" UUID,
ADD COLUMN     "motif_annulation" TEXT;

-- CreateTable
CREATE TABLE "tres_bordereau_remise" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_bordereau" VARCHAR(30) NOT NULL,
    "exercice_comptable" INTEGER NOT NULL,
    "compte_banque_id" UUID NOT NULL,
    "type_bordereau" "RemittanceType" NOT NULL,
    "date_remise" DATE NOT NULL,
    "statut" "RemittanceStatus" NOT NULL DEFAULT 'BROUILLON',
    "nb_pieces" INTEGER NOT NULL DEFAULT 0,
    "montant_total_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "montant_lettres_fr" TEXT,
    "montant_lettres_ar" TEXT,
    "notes" TEXT,
    "submitted_at" TIMESTAMPTZ(6),
    "submitted_by" UUID,
    "closed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "tres_bordereau_remise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tres_bordereau_remise_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bordereau_id" UUID NOT NULL,
    "reglement_id" UUID NOT NULL,
    "montant_tnd" DECIMAL(15,3) NOT NULL,
    "est_representation" BOOLEAN NOT NULL DEFAULT false,
    "statut_ligne" "RemittanceLineStatus" NOT NULL DEFAULT 'EN_ATTENTE',
    "date_sort" DATE,
    "frais_bancaires_tnd" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tres_bordereau_remise_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_reglement_regularisation" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reglement_regularisation_id" UUID NOT NULL,
    "reglement_impaye_id" UUID NOT NULL,
    "montant_impute_tnd" DECIMAL(15,3) NOT NULL,
    "date_imputation" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "statut" "AllocationStatus" NOT NULL DEFAULT 'ACTIF',
    "cancelled_at" TIMESTAMPTZ(6),
    "cancelled_by" UUID,
    "motif_annulation" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "com_reglement_regularisation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "com_reglement_regularisation_not_self_chk" CHECK ("reglement_regularisation_id" <> "reglement_impaye_id")
);

-- CreateIndex
CREATE INDEX "tres_bordereau_remise_tenant_id_idx" ON "tres_bordereau_remise"("tenant_id");

-- CreateIndex
CREATE INDEX "tres_bordereau_remise_tenant_id_statut_idx" ON "tres_bordereau_remise"("tenant_id", "statut");

-- CreateIndex
CREATE INDEX "tres_bordereau_remise_tenant_id_compte_banque_id_idx" ON "tres_bordereau_remise"("tenant_id", "compte_banque_id");

-- CreateIndex
CREATE INDEX "tres_bordereau_remise_tenant_id_date_remise_idx" ON "tres_bordereau_remise"("tenant_id", "date_remise");

-- CreateIndex
CREATE UNIQUE INDEX "tres_bordereau_remise_tenant_id_numero_bordereau_key" ON "tres_bordereau_remise"("tenant_id", "numero_bordereau");

-- CreateIndex
CREATE INDEX "tres_bordereau_remise_ligne_tenant_id_bordereau_id_idx" ON "tres_bordereau_remise_ligne"("tenant_id", "bordereau_id");

-- CreateIndex
CREATE INDEX "tres_bordereau_remise_ligne_tenant_id_reglement_id_idx" ON "tres_bordereau_remise_ligne"("tenant_id", "reglement_id");

-- CreateIndex
CREATE INDEX "tres_bordereau_remise_ligne_tenant_id_reglement_id_statut_l_idx" ON "tres_bordereau_remise_ligne"("tenant_id", "reglement_id", "statut_ligne");

-- CreateIndex
CREATE UNIQUE INDEX "tres_bordereau_remise_ligne_tenant_id_bordereau_id_reglemen_key" ON "tres_bordereau_remise_ligne"("tenant_id", "bordereau_id", "reglement_id");

-- Partial unique index: a payment can have at most one EN_ATTENTE remittance line per tenant
CREATE UNIQUE INDEX "tres_bordereau_remise_ligne_single_pending_idx"
  ON "tres_bordereau_remise_ligne"("tenant_id", "reglement_id")
  WHERE "statut_ligne" = 'EN_ATTENTE';

-- CreateIndex
CREATE INDEX "com_reglement_regularisation_tenant_id_reglement_regularisa_idx" ON "com_reglement_regularisation"("tenant_id", "reglement_regularisation_id");

-- CreateIndex
CREATE INDEX "com_reglement_regularisation_tenant_id_reglement_impaye_id_idx" ON "com_reglement_regularisation"("tenant_id", "reglement_impaye_id");

-- CreateIndex
CREATE INDEX "com_reglement_regularisation_tenant_id_statut_idx" ON "com_reglement_regularisation"("tenant_id", "statut");

-- CreateIndex
CREATE INDEX "com_reglement_tenant_id_client_id_reliquat_impaye_tnd_idx" ON "com_reglement"("tenant_id", "client_id", "reliquat_impaye_tnd");

-- CreateIndex
CREATE INDEX "tres_mouvement_compte_tenant_id_bordereau_id_idx" ON "tres_mouvement_compte"("tenant_id", "bordereau_id");

-- AddForeignKey
ALTER TABLE "tres_mouvement_compte" ADD CONSTRAINT "tres_mouvement_compte_bordereau_id_fkey" FOREIGN KEY ("bordereau_id") REFERENCES "tres_bordereau_remise"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tres_bordereau_remise" ADD CONSTRAINT "tres_bordereau_remise_compte_banque_id_fkey" FOREIGN KEY ("compte_banque_id") REFERENCES "ref_compte_tresorerie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tres_bordereau_remise_ligne" ADD CONSTRAINT "tres_bordereau_remise_ligne_bordereau_id_fkey" FOREIGN KEY ("bordereau_id") REFERENCES "tres_bordereau_remise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tres_bordereau_remise_ligne" ADD CONSTRAINT "tres_bordereau_remise_ligne_reglement_id_fkey" FOREIGN KEY ("reglement_id") REFERENCES "com_reglement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_reglement_regularisation" ADD CONSTRAINT "com_reglement_regularisation_reglement_regularisation_id_fkey" FOREIGN KEY ("reglement_regularisation_id") REFERENCES "com_reglement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_reglement_regularisation" ADD CONSTRAINT "com_reglement_regularisation_reglement_impaye_id_fkey" FOREIGN KEY ("reglement_impaye_id") REFERENCES "com_reglement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
