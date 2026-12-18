-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('EN_COURS', 'BLOQUEE_ENCOURS', 'LIVREE_PARTIELLEMENT', 'LIVREE', 'SOLDEE', 'EN_ANNULATION', 'ANNULEE');

-- CreateTable
CREATE TABLE "com_commande" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "numero_commande" VARCHAR(30) NOT NULL,
    "devis_id" UUID,
    "client_id" UUID NOT NULL,
    "secteur_zone_id" UUID NOT NULL,
    "date_commande" DATE NOT NULL,
    "date_livraison_prevue" DATE NOT NULL,
    "modalite_paiement_id" UUID NOT NULL,
    "responsable_suivi_id" UUID NOT NULL,
    "formule_penalite_id" UUID,
    "statut" "OrderStatus" NOT NULL DEFAULT 'EN_COURS',
    "statut_avant_annulation" "OrderStatus",
    "est_bloquee_encours" BOOLEAN NOT NULL DEFAULT false,
    "depassement_encours_tnd" DECIMAL(15,3),
    "debloquee_par_user_id" UUID,
    "debloquee_at" TIMESTAMPTZ(6),
    "motif_deblocage" TEXT,
    "motif_solde_annul_id" UUID,
    "demandeur_annulation_id" UUID,
    "valideur_annulation_id" UUID,
    "commentaire_cycle" TEXT,
    "commandes_doublons_ids" JSONB NOT NULL DEFAULT '[]',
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
    "client_snapshot_json" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "com_commande_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "com_commande_ligne" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "commande_id" UUID NOT NULL,
    "ordre" INTEGER NOT NULL,
    "article_id" UUID NOT NULL,
    "code_article_snapshot" VARCHAR(30) NOT NULL,
    "designation_snapshot_fr" VARCHAR(200) NOT NULL,
    "designation_snapshot_ar" VARCHAR(200),
    "designation_complementaire" VARCHAR(300),
    "unite_code_snapshot" VARCHAR(40) NOT NULL,
    "qte_commandee" DECIMAL(12,3) NOT NULL,
    "qte_livree" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "qte_facturee" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "qte_soldee" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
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

    CONSTRAINT "com_commande_ligne_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "com_commande_devis_id_key" ON "com_commande"("devis_id");

-- CreateIndex
CREATE INDEX "com_commande_tenant_id_idx" ON "com_commande"("tenant_id");

-- CreateIndex
CREATE INDEX "com_commande_tenant_id_statut_idx" ON "com_commande"("tenant_id", "statut");

-- CreateIndex
CREATE INDEX "com_commande_tenant_id_client_id_idx" ON "com_commande"("tenant_id", "client_id");

-- CreateIndex
CREATE INDEX "com_commande_tenant_id_date_commande_idx" ON "com_commande"("tenant_id", "date_commande");

-- CreateIndex
CREATE UNIQUE INDEX "com_commande_tenant_id_numero_commande_key" ON "com_commande"("tenant_id", "numero_commande");

-- CreateIndex
CREATE INDEX "com_commande_ligne_tenant_id_commande_id_idx" ON "com_commande_ligne"("tenant_id", "commande_id");

-- CreateIndex
CREATE INDEX "com_commande_ligne_tenant_id_article_id_idx" ON "com_commande_ligne"("tenant_id", "article_id");

-- AddForeignKey
ALTER TABLE "com_commande" ADD CONSTRAINT "com_commande_devis_id_fkey" FOREIGN KEY ("devis_id") REFERENCES "com_devis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_commande" ADD CONSTRAINT "com_commande_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "ref_client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_commande" ADD CONSTRAINT "com_commande_secteur_zone_id_fkey" FOREIGN KEY ("secteur_zone_id") REFERENCES "ref_secteur_zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_commande" ADD CONSTRAINT "com_commande_modalite_paiement_id_fkey" FOREIGN KEY ("modalite_paiement_id") REFERENCES "ref_modalite_paiement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_commande" ADD CONSTRAINT "com_commande_formule_penalite_id_fkey" FOREIGN KEY ("formule_penalite_id") REFERENCES "ref_formule_penalite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_commande" ADD CONSTRAINT "com_commande_motif_solde_annul_id_fkey" FOREIGN KEY ("motif_solde_annul_id") REFERENCES "ref_motif_action"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_commande_ligne" ADD CONSTRAINT "com_commande_ligne_commande_id_fkey" FOREIGN KEY ("commande_id") REFERENCES "com_commande"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_commande_ligne" ADD CONSTRAINT "com_commande_ligne_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "ref_article_service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "com_commande_ligne" ADD CONSTRAINT "com_commande_ligne_tva_id_fkey" FOREIGN KEY ("tva_id") REFERENCES "ref_tva"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
