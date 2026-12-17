-- CreateEnum
CREATE TYPE "ArticleNature" AS ENUM ('BIEN', 'SERVICE', 'LICENCE', 'FORFAIT');

-- CreateEnum
CREATE TYPE "ArticleType" AS ENUM ('SERVICE', 'LICENCE', 'BIEN', 'ELEMENT_FACTURATION');

-- CreateEnum
CREATE TYPE "ArticleStatus" AS ENUM ('ACTIF', 'INACTIF', 'OBSOLETE');

-- CreateTable
CREATE TABLE "ref_famille_article" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "libelle_fr" VARCHAR(120) NOT NULL,
    "libelle_ar" VARCHAR(120),
    "nature" "ArticleNature" NOT NULL DEFAULT 'SERVICE',
    "taux_tva_defaut" DECIMAL(5,2) NOT NULL DEFAULT 19.00,
    "compte_produit" VARCHAR(20) NOT NULL,
    "axe_analytique_code" VARCHAR(30),
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_famille_article_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ref_sous_famille_article" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "famille_id" UUID NOT NULL,
    "parent_sous_famille_id" UUID,
    "path" VARCHAR(1024) NOT NULL,
    "libelle_fr" VARCHAR(120) NOT NULL,
    "libelle_ar" VARCHAR(120),
    "remise_max_pct" DECIMAL(5,2),
    "description" TEXT,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_sous_famille_article_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_sous_famille_article_no_self_parent" CHECK ("parent_sous_famille_id" IS NULL OR "parent_sous_famille_id" <> "id")
);

-- CreateTable
CREATE TABLE "ref_article_service" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "type_article" "ArticleType" NOT NULL DEFAULT 'SERVICE',
    "designation_fr" VARCHAR(200) NOT NULL,
    "designation_ar" VARCHAR(200),
    "famille_id" UUID NOT NULL,
    "sous_famille_id" UUID NOT NULL,
    "unite_id" UUID NOT NULL,
    "prix_unitaire_ht" DECIMAL(15,3) NOT NULL DEFAULT 0.000,
    "taux_tva" DECIMAL(5,2) NOT NULL DEFAULT 19.00,
    "soumis_fodec" BOOLEAN NOT NULL DEFAULT false,
    "prix_verrouille_facture" BOOLEAN NOT NULL DEFAULT true,
    "elements_lies_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "statut" "ArticleStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_article_service_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_article_service_prix_non_negative" CHECK ("prix_unitaire_ht" >= 0)
);

-- CreateIndex
CREATE INDEX "ref_famille_article_tenant_id_idx" ON "ref_famille_article"("tenant_id");
CREATE UNIQUE INDEX "ref_famille_article_tenant_id_code_key" ON "ref_famille_article"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "ref_sous_famille_article_tenant_id_idx" ON "ref_sous_famille_article"("tenant_id");
CREATE INDEX "ref_sous_famille_article_tenant_id_famille_id_idx" ON "ref_sous_famille_article"("tenant_id", "famille_id");
CREATE INDEX "ref_sous_famille_article_tenant_id_parent_sous_famille_id_idx" ON "ref_sous_famille_article"("tenant_id", "parent_sous_famille_id");
CREATE INDEX "ref_sous_famille_article_tenant_id_path_idx" ON "ref_sous_famille_article"("tenant_id", "path");
CREATE UNIQUE INDEX "ref_sous_famille_article_tenant_id_code_key" ON "ref_sous_famille_article"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "ref_article_service_tenant_id_idx" ON "ref_article_service"("tenant_id");
CREATE INDEX "ref_article_service_tenant_id_famille_id_idx" ON "ref_article_service"("tenant_id", "famille_id");
CREATE INDEX "ref_article_service_tenant_id_sous_famille_id_idx" ON "ref_article_service"("tenant_id", "sous_famille_id");
CREATE INDEX "ref_article_service_tenant_id_unite_id_idx" ON "ref_article_service"("tenant_id", "unite_id");
CREATE UNIQUE INDEX "ref_article_service_tenant_id_code_key" ON "ref_article_service"("tenant_id", "code");

-- AddForeignKey
ALTER TABLE "ref_sous_famille_article" ADD CONSTRAINT "ref_sous_famille_article_famille_id_fkey" FOREIGN KEY ("famille_id") REFERENCES "ref_famille_article"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ref_sous_famille_article" ADD CONSTRAINT "ref_sous_famille_article_parent_sous_famille_id_fkey" FOREIGN KEY ("parent_sous_famille_id") REFERENCES "ref_sous_famille_article"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_article_service" ADD CONSTRAINT "ref_article_service_famille_id_fkey" FOREIGN KEY ("famille_id") REFERENCES "ref_famille_article"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ref_article_service" ADD CONSTRAINT "ref_article_service_sous_famille_id_fkey" FOREIGN KEY ("sous_famille_id") REFERENCES "ref_sous_famille_article"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ref_article_service" ADD CONSTRAINT "ref_article_service_unite_id_fkey" FOREIGN KEY ("unite_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
