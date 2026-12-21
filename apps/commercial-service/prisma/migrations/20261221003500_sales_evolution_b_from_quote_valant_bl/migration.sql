-- AlterTable: com_devis_ligne — ajout qte_facturee_directe
ALTER TABLE "com_devis_ligne"
ADD COLUMN "qte_facturee_directe" DECIMAL(12, 3) NOT NULL DEFAULT 0.000;

-- AlterTable: com_facture — ajout devis_id et valant_bl
ALTER TABLE "com_facture"
ADD COLUMN "devis_id" UUID,
ADD COLUMN "valant_bl" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: com_facture_ligne — ajout devis_ligne_id
ALTER TABLE "com_facture_ligne"
ADD COLUMN "devis_ligne_id" UUID;

-- CreateIndex
CREATE INDEX "com_facture_tenant_id_devis_id_idx" ON "com_facture"("tenant_id", "devis_id");

-- CreateIndex
CREATE INDEX "com_facture_ligne_tenant_id_devis_ligne_id_idx" ON "com_facture_ligne"("tenant_id", "devis_ligne_id");

-- AddForeignKey
ALTER TABLE "com_facture"
ADD CONSTRAINT "com_facture_devis_id_fkey"
FOREIGN KEY ("devis_id") REFERENCES "com_devis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_facture_ligne"
ADD CONSTRAINT "com_facture_ligne_devis_ligne_id_fkey"
FOREIGN KEY ("devis_ligne_id") REFERENCES "com_devis_ligne"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
