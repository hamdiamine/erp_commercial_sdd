-- Refactor ref_secteur_zone: dynamic type_entite_id (FK -> ref_vocabulaire) & materialized path
-- Drop legacy fixed enum SectorEntityType and flat gouvernorat column.

-- 1. Drop legacy indexes on type_entite and gouvernorat
DROP INDEX IF EXISTS "ref_secteur_zone_tenant_id_type_entite_idx";
DROP INDEX IF EXISTS "ref_secteur_zone_tenant_id_gouvernorat_idx";

-- 2. Add new columns as nullable first to allow safe backfill of any existing rows
ALTER TABLE "ref_secteur_zone"
  ADD COLUMN "type_entite_id" UUID,
  ADD COLUMN "path" VARCHAR(1024);

-- 3. Backfill TYPE_ENTITE vocabulary type & entries for any existing tenants in ref_secteur_zone
INSERT INTO "ref_type_vocabulaire" ("id", "tenant_id", "code", "libelle_fr", "libelle_ar", "is_hierarchical", "is_system", "created_at", "created_by", "updated_at", "updated_by", "version_lock")
SELECT
  gen_random_uuid(),
  s."tenant_id",
  'TYPE_ENTITE',
  'Types d''entités géographiques',
  'أنواع الكيانات الجغرافية',
  false,
  true,
  NOW(),
  '00000000-0000-4000-8000-000000000000'::uuid,
  NOW(),
  '00000000-0000-4000-8000-000000000000'::uuid,
  1
FROM (SELECT DISTINCT "tenant_id" FROM "ref_secteur_zone") s
ON CONFLICT ("tenant_id", "code") DO NOTHING;

INSERT INTO "ref_vocabulaire" ("id", "tenant_id", "type_vocabulaire_id", "code", "libelle_fr", "libelle_ar", "ordre_affichage", "statut", "created_at", "created_by", "updated_at", "updated_by", "version_lock")
SELECT
  gen_random_uuid(),
  vt."tenant_id",
  vt."id",
  v.code,
  v.libelle_fr,
  v.libelle_ar,
  v.ordre,
  'ACTIF'::"ActiveStatus",
  NOW(),
  '00000000-0000-4000-8000-000000000000'::uuid,
  NOW(),
  '00000000-0000-4000-8000-000000000000'::uuid,
  1
FROM "ref_type_vocabulaire" vt
CROSS JOIN (
  VALUES
    ('DIRECTION_CENTRALE', 'Direction Centrale', 'الإدارة المركزية', 1),
    ('DIRECTION_REGIONALE', 'Direction Régionale', 'الإدارة الجهوية', 2),
    ('GOUVERNORAT', 'Gouvernorat', 'ولاية', 3),
    ('ZONE', 'Zone', 'منطقة', 4),
    ('SECTEUR', 'Secteur', 'قطاع', 5)
) AS v(code, libelle_fr, libelle_ar, ordre)
WHERE vt."code" = 'TYPE_ENTITE'
ON CONFLICT ("tenant_id", "type_vocabulaire_id", "code") DO NOTHING;

-- Map existing rows' legacy type_entite enum value to the new type_entite_id FK
UPDATE "ref_secteur_zone" s
SET "type_entite_id" = voc."id"
FROM "ref_type_vocabulaire" vt
JOIN "ref_vocabulaire" voc
  ON voc."type_vocabulaire_id" = vt."id"
 AND voc."tenant_id" = vt."tenant_id"
WHERE vt."tenant_id" = s."tenant_id"
  AND vt."code" = 'TYPE_ENTITE'
  AND voc."code" = s."type_entite"::text
  AND s."type_entite_id" IS NULL;

-- Backfill materialized path recursively for any existing rows
WITH RECURSIVE sector_paths AS (
  SELECT
    "id",
    "tenant_id",
    '/' || "id"::text || '/' AS computed_path
  FROM "ref_secteur_zone"
  WHERE "parent_id" IS NULL
  UNION ALL
  SELECT
    c."id",
    c."tenant_id",
    p.computed_path || c."id"::text || '/' AS computed_path
  FROM "ref_secteur_zone" c
  JOIN sector_paths p
    ON c."parent_id" = p."id"
   AND c."tenant_id" = p."tenant_id"
)
UPDATE "ref_secteur_zone" s
SET "path" = sp.computed_path
FROM sector_paths sp
WHERE s."id" = sp."id"
  AND s."tenant_id" = sp."tenant_id"
  AND s."path" IS NULL;

-- 4. Enforce NOT NULL constraints and drop legacy columns & enum
ALTER TABLE "ref_secteur_zone"
  ALTER COLUMN "type_entite_id" SET NOT NULL,
  ALTER COLUMN "path" SET NOT NULL,
  DROP COLUMN "type_entite",
  DROP COLUMN "gouvernorat";

DROP TYPE IF EXISTS "SectorEntityType";

-- 5. Add foreign key and new composite indexes
ALTER TABLE "ref_secteur_zone"
  ADD CONSTRAINT "ref_secteur_zone_type_entite_id_fkey"
  FOREIGN KEY ("type_entite_id") REFERENCES "ref_vocabulaire"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "ref_secteur_zone_tenant_id_type_entite_id_idx"
  ON "ref_secteur_zone"("tenant_id", "type_entite_id");

CREATE INDEX "ref_secteur_zone_tenant_id_path_idx"
  ON "ref_secteur_zone"("tenant_id", "path");
