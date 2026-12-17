-- DropForeignKey
ALTER TABLE "ref_vocabulaire" DROP CONSTRAINT IF EXISTS "ref_vocabulaire_parent_id_fkey";

-- DropIndex
DROP INDEX IF EXISTS "ref_vocabulaire_tenant_id_parent_id_idx";

-- AlterTable
ALTER TABLE "ref_vocabulaire" DROP COLUMN IF EXISTS "parent_id";

-- CreateTable
CREATE TABLE "ref_vocabulaire_hierarchie" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "parent_vocabulaire_id" UUID NOT NULL,
    "child_vocabulaire_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "ref_vocabulaire_hierarchie_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ref_vocabulaire_hierarchie_no_self_ref_chk" CHECK ("parent_vocabulaire_id" <> "child_vocabulaire_id")
);

-- CreateIndex
CREATE INDEX "ref_vocabulaire_hierarchie_tenant_id_parent_vocabulaire_id_idx" ON "ref_vocabulaire_hierarchie"("tenant_id", "parent_vocabulaire_id");

-- CreateIndex
CREATE INDEX "ref_vocabulaire_hierarchie_tenant_id_child_vocabulaire_id_idx" ON "ref_vocabulaire_hierarchie"("tenant_id", "child_vocabulaire_id");

-- CreateIndex
CREATE UNIQUE INDEX "ref_vocabulaire_hierarchie_tenant_id_parent_vocabulaire_id__key" ON "ref_vocabulaire_hierarchie"("tenant_id", "parent_vocabulaire_id", "child_vocabulaire_id");

-- AddForeignKey
ALTER TABLE "ref_vocabulaire_hierarchie" ADD CONSTRAINT "ref_vocabulaire_hierarchie_parent_vocabulaire_id_fkey" FOREIGN KEY ("parent_vocabulaire_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_vocabulaire_hierarchie" ADD CONSTRAINT "ref_vocabulaire_hierarchie_child_vocabulaire_id_fkey" FOREIGN KEY ("child_vocabulaire_id") REFERENCES "ref_vocabulaire"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
