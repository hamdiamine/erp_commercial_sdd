-- CreateEnum
CREATE TYPE "SectorEntityType" AS ENUM ('DIRECTION_CENTRALE', 'DIRECTION_REGIONALE', 'ZONE', 'SECTEUR');

-- CreateTable
CREATE TABLE "ref_secteur_zone" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "libelle_fr" VARCHAR(120) NOT NULL,
    "libelle_ar" VARCHAR(120),
    "type_entite" "SectorEntityType" NOT NULL DEFAULT 'DIRECTION_REGIONALE',
    "gouvernorat" VARCHAR(60) NOT NULL,
    "parent_id" UUID,
    "responsable_user_id" UUID,
    "statut" "ActiveStatus" NOT NULL DEFAULT 'ACTIF',
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_by" UUID NOT NULL,
    "version_lock" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ref_secteur_zone_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_secteur_zone_no_self_parent" CHECK ("parent_id" IS NULL OR "parent_id" <> "id")
);

-- CreateIndex
CREATE INDEX "ref_secteur_zone_tenant_id_idx" ON "ref_secteur_zone"("tenant_id");

-- CreateIndex
CREATE INDEX "ref_secteur_zone_tenant_id_parent_id_idx" ON "ref_secteur_zone"("tenant_id", "parent_id");

-- CreateIndex
CREATE INDEX "ref_secteur_zone_tenant_id_type_entite_idx" ON "ref_secteur_zone"("tenant_id", "type_entite");

-- CreateIndex
CREATE INDEX "ref_secteur_zone_tenant_id_gouvernorat_idx" ON "ref_secteur_zone"("tenant_id", "gouvernorat");

-- CreateIndex
CREATE UNIQUE INDEX "ref_secteur_zone_tenant_id_code_key" ON "ref_secteur_zone"("tenant_id", "code");

-- AddForeignKey
ALTER TABLE "ref_secteur_zone" ADD CONSTRAINT "ref_secteur_zone_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "ref_secteur_zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
