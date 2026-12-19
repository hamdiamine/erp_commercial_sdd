-- Evolution A (03-sales-flow):
-- 1. Quote -> Multi-Orders (1:N) with line-level ordered quantity tracking (qte_commandee, devis_ligne_id)
-- 2. QuoteStatus.CONVERTI_PARTIELLEMENT + audited expired-quote unlock fields
-- 3. Customer PO reference (reference_bc_client) on SalesOrder

-- AlterEnum
ALTER TYPE "QuoteStatus" ADD VALUE IF NOT EXISTS 'CONVERTI_PARTIELLEMENT';

-- DropIndex (remove 1:1 unique constraint on com_commande.devis_id)
DROP INDEX IF EXISTS "com_commande_devis_id_key";

-- AlterTable com_devis
ALTER TABLE "com_devis"
  ADD COLUMN "expiration_debloquee" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "debloque_expiration_par" UUID,
  ADD COLUMN "debloque_expiration_at" TIMESTAMPTZ(6),
  ADD COLUMN "motif_deblocage_expiration" TEXT;

-- AlterTable com_devis_ligne
ALTER TABLE "com_devis_ligne"
  ADD COLUMN "qte_commandee" DECIMAL(12,3) NOT NULL DEFAULT 0.000;

-- Backfill qte_commandee for existing CONVERTI quotes so reliquats stay consistent
UPDATE "com_devis_ligne" dl
SET "qte_commandee" = dl."quantite"
FROM "com_devis" d
WHERE dl."devis_id" = d."id"
  AND d."statut" = 'CONVERTI'
  AND dl."qte_commandee" = 0.000;

-- AlterTable com_commande
ALTER TABLE "com_commande"
  ADD COLUMN "reference_bc_client" VARCHAR(100);

-- AlterTable com_commande_ligne
ALTER TABLE "com_commande_ligne"
  ADD COLUMN "devis_ligne_id" UUID;

-- CreateIndex
CREATE INDEX "com_commande_tenant_id_devis_id_idx" ON "com_commande"("tenant_id", "devis_id");
CREATE INDEX "com_commande_tenant_id_reference_bc_client_idx" ON "com_commande"("tenant_id", "reference_bc_client");
CREATE INDEX "com_commande_ligne_tenant_id_devis_ligne_id_idx" ON "com_commande_ligne"("tenant_id", "devis_ligne_id");

-- AddForeignKey
ALTER TABLE "com_commande_ligne"
  ADD CONSTRAINT "com_commande_ligne_devis_ligne_id_fkey"
  FOREIGN KEY ("devis_ligne_id") REFERENCES "com_devis_ligne"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
