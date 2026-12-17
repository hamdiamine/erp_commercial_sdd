-- CreateEnum PaymentMethod
DO $$ BEGIN
  CREATE TYPE "PaymentMethod" AS ENUM ('ESPECES', 'CHEQUE', 'EFFET_TRAITE', 'VIREMENT');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateEnum DueDateBase
DO $$ BEGIN
  CREATE TYPE "DueDateBase" AS ENUM ('DATE_FACTURATION', 'DATE_CONVENTION', 'DATE_LIVRAISON');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateEnum ReasonUsageCategory
DO $$ BEGIN
  CREATE TYPE "ReasonUsageCategory" AS ENUM (
    'MOTIF_RECLAMATION',
    'MOTIF_SOLDE_CMD',
    'MOTIF_REJET',
    'ACTION_RECOUVREMENT',
    'RESULTAT_RECOUVREMENT'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateEnum TriggerMode
DO $$ BEGIN
  CREATE TYPE "TriggerMode" AS ENUM ('AUTOMATIQUE', 'CALENDAIRE', 'MANUEL');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable ref_modalite_paiement
CREATE TABLE IF NOT EXISTS "ref_modalite_paiement" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "libelle_fr" VARCHAR(150) NOT NULL,
    "libelle_ar" VARCHAR(150),
    "mode_reglement" "PaymentMethod" NOT NULL,
    "base_calcul_echeance" "DueDateBase" NOT NULL,
    "nb_jours" INTEGER NOT NULL,
    "fin_de_mois" BOOLEAN NOT NULL DEFAULT false,
    "nb_echeances" INTEGER NOT NULL,
    "tranches_json" JSONB NOT NULL,
    "taux_rs_defaut" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_modalite_paiement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_modalite_paiement_nb_jours_non_negative" CHECK ("nb_jours" >= 0),
    CONSTRAINT "ref_modalite_paiement_nb_echeances_positive" CHECK ("nb_echeances" >= 1),
    CONSTRAINT "ref_modalite_paiement_taux_rs_range" CHECK ("taux_rs_defaut" >= 0 AND "taux_rs_defaut" <= 100)
);

CREATE UNIQUE INDEX IF NOT EXISTS "ref_modalite_paiement_tenant_id_code_key"
    ON "ref_modalite_paiement"("tenant_id", "code");
CREATE INDEX IF NOT EXISTS "ref_modalite_paiement_tenant_id_idx"
    ON "ref_modalite_paiement"("tenant_id");
CREATE INDEX IF NOT EXISTS "ref_modalite_paiement_tenant_id_mode_reglement_idx"
    ON "ref_modalite_paiement"("tenant_id", "mode_reglement");
CREATE INDEX IF NOT EXISTS "ref_modalite_paiement_tenant_id_base_calcul_echeance_idx"
    ON "ref_modalite_paiement"("tenant_id", "base_calcul_echeance");

-- CreateTable ref_motif_action
CREATE TABLE IF NOT EXISTS "ref_motif_action" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "categorie_usage" "ReasonUsageCategory" NOT NULL,
    "libelle_fr" VARCHAR(150) NOT NULL,
    "libelle_ar" VARCHAR(150),
    "mode_declenchement" "TriggerMode" NOT NULL DEFAULT 'MANUEL',
    "delai_apres_echeance_j" INTEGER,
    "ordre_escalade" INTEGER,
    "modele_message_code" VARCHAR(60),
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_motif_action_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_motif_action_delai_positive" CHECK ("delai_apres_echeance_j" IS NULL OR "delai_apres_echeance_j" >= 1),
    CONSTRAINT "ref_motif_action_ordre_positive" CHECK ("ordre_escalade" IS NULL OR "ordre_escalade" >= 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS "ref_motif_action_tenant_id_code_key"
    ON "ref_motif_action"("tenant_id", "code");
CREATE INDEX IF NOT EXISTS "ref_motif_action_tenant_id_idx"
    ON "ref_motif_action"("tenant_id");
CREATE INDEX IF NOT EXISTS "ref_motif_action_tenant_id_categorie_usage_idx"
    ON "ref_motif_action"("tenant_id", "categorie_usage");

-- Index unique partiel garantissant l'unicité de ordre_escalade pour les actions de recouvrement automatiques actives
CREATE UNIQUE INDEX IF NOT EXISTS "ref_motif_action_auto_escalation_unique"
    ON "ref_motif_action"("tenant_id", "ordre_escalade")
    WHERE "categorie_usage" = 'ACTION_RECOUVREMENT'
      AND "mode_declenchement" = 'AUTOMATIQUE'
      AND "statut" = 'ACTIF'
      AND "ordre_escalade" IS NOT NULL;
