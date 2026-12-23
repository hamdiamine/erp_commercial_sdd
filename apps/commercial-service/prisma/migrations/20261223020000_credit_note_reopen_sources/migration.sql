-- RenameColumn (non destructive)
ALTER TABLE "com_avoir" RENAME COLUMN "reouvrir_bl_pour_refacturation" TO "reouvrir_source_pour_refacturation";

-- AlterTable
ALTER TABLE "com_avoir"
ADD COLUMN "sources_reouvertes" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "sources_reouvertes_at" TIMESTAMPTZ(6),
ADD COLUMN "sources_reouvertes_par" UUID,
ADD COLUMN "motif_reouverture_sources" TEXT;

-- Idempotent backfill for already validated credit notes with reopen enabled
UPDATE "com_avoir"
SET "sources_reouvertes" = true,
    "sources_reouvertes_at" = COALESCE("validated_at", NOW())
WHERE "statut" = 'VALIDEE'
  AND "reouvrir_source_pour_refacturation" = true
  AND "sources_reouvertes" = false;
