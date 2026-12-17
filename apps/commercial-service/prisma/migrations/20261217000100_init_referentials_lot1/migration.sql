-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ActiveStatus" AS ENUM ('ACTIF', 'INACTIF');

-- CreateEnum
CREATE TYPE "GeneralParameterValueType" AS ENUM ('STRING', 'INTEGER', 'DECIMAL_MILLIMES', 'PERCENT', 'BOOLEAN');

-- CreateTable
CREATE TABLE "ref_parametre_general" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "libelle_fr" VARCHAR(150) NOT NULL,
    "libelle_ar" VARCHAR(150),
    "type_valeur" "GeneralParameterValueType" NOT NULL,
    "valeur_numerique" DECIMAL(18,3),
    "valeur_string" VARCHAR(500),
    "modifiable" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_parametre_general_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ref_type_vocabulaire" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "libelle_fr" VARCHAR(120) NOT NULL,
    "libelle_ar" VARCHAR(120),
    "is_hierarchical" BOOLEAN NOT NULL DEFAULT true,
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_type_vocabulaire_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ref_vocabulaire" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "type_vocabulaire_id" UUID NOT NULL,
    "parent_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "libelle_fr" VARCHAR(150) NOT NULL,
    "libelle_ar" VARCHAR(150),
    "ordre_affichage" INTEGER NOT NULL DEFAULT 0,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_vocabulaire_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ref_parametre_general_tenant_id_idx" ON "ref_parametre_general"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "ref_parametre_general_tenant_id_code_key" ON "ref_parametre_general"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "ref_type_vocabulaire_tenant_id_idx" ON "ref_type_vocabulaire"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "ref_type_vocabulaire_tenant_id_code_key" ON "ref_type_vocabulaire"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "ref_vocabulaire_tenant_id_type_vocabulaire_id_idx" ON "ref_vocabulaire"("tenant_id", "type_vocabulaire_id");

-- CreateIndex
CREATE INDEX "ref_vocabulaire_tenant_id_parent_id_idx" ON "ref_vocabulaire"("tenant_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "ref_vocabulaire_tenant_id_type_vocabulaire_id_code_key" ON "ref_vocabulaire"("tenant_id", "type_vocabulaire_id", "code");

-- AddForeignKey
ALTER TABLE "ref_vocabulaire" ADD CONSTRAINT "ref_vocabulaire_type_vocabulaire_id_fkey" FOREIGN KEY ("type_vocabulaire_id") REFERENCES "ref_type_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_vocabulaire" ADD CONSTRAINT "ref_vocabulaire_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

