-- Lot 1D: Additive sales <-> stock coupling columns (100% non-destructive)

-- AlterTable
ALTER TABLE "com_commande" ADD COLUMN     "depot_id" UUID;

-- AlterTable
ALTER TABLE "com_bon_livraison" ADD COLUMN     "depot_id" UUID,
ADD COLUMN     "stock_mouvement_genere" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "com_facture" ADD COLUMN     "depot_id" UUID,
ADD COLUMN     "stock_mouvement_genere" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "com_avoir" ADD COLUMN     "depot_id" UUID,
ADD COLUMN     "reintegrer_stock" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stock_mouvement_genere" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "com_commande_tenant_id_depot_id_idx" ON "com_commande"("tenant_id", "depot_id");

-- CreateIndex
CREATE INDEX "com_bon_livraison_tenant_id_depot_id_idx" ON "com_bon_livraison"("tenant_id", "depot_id");

-- CreateIndex
CREATE INDEX "com_facture_tenant_id_depot_id_idx" ON "com_facture"("tenant_id", "depot_id");

-- CreateIndex
CREATE INDEX "com_avoir_tenant_id_depot_id_idx" ON "com_avoir"("tenant_id", "depot_id");

-- AddForeignKey
ALTER TABLE "com_commande" ADD CONSTRAINT "com_commande_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_bon_livraison" ADD CONSTRAINT "com_bon_livraison_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_facture" ADD CONSTRAINT "com_facture_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_avoir" ADD CONSTRAINT "com_avoir_depot_id_fkey" FOREIGN KEY ("depot_id") REFERENCES "stk_depot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
