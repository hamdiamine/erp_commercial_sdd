import { z } from "zod";

export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);

const sectorCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{2,20}$/, "Code must be 2 to 20 alphanumeric, '_' or '-' characters");

export const sectorIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listSectorsQuerySchema = z.object({
  type_entite_id: z.string().uuid().optional(),
  typeEntiteId: z.string().uuid().optional(),
  statut: activeStatusSchema.optional(),
  search: z.string().trim().min(1).max(120).optional(),
  q: z.string().trim().min(1).max(120).optional(),
  ancestor_id: z.string().uuid().optional(),
  ancestorId: z.string().uuid().optional()
});

export const createSectorBodySchema = z.object({
  code: sectorCodeSchema,
  libelle_fr: z.string().trim().min(3).max(120),
  libelle_ar: z.string().trim().max(120).nullable().optional(),
  type_entite_id: z.string().uuid(),
  parent_id: z.string().uuid().nullable().optional(),
  responsable_user_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional()
});

export const updateSectorBodySchema = z
  .object({
    code: sectorCodeSchema.optional(),
    libelle_fr: z.string().trim().min(3).max(120).optional(),
    libelle_ar: z.string().trim().max(120).nullable().optional(),
    type_entite_id: z.string().uuid().optional(),
    parent_id: z.string().uuid().nullable().optional(),
    responsable_user_id: z.string().uuid().nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    version_lock: z.number().int().positive().optional()
  })
  .refine(
    (data) =>
      data.code !== undefined ||
      data.libelle_fr !== undefined ||
      data.libelle_ar !== undefined ||
      data.type_entite_id !== undefined ||
      data.parent_id !== undefined ||
      data.responsable_user_id !== undefined ||
      data.description !== undefined,
    { message: "At least one updatable field must be provided" }
  );

export const updateSectorStatusBodySchema = z.object({
  statut: activeStatusSchema,
  version_lock: z.number().int().positive().optional()
});

export type ActiveStatusValue = z.infer<typeof activeStatusSchema>;
export type SectorIdParams = z.infer<typeof sectorIdParamsSchema>;
export type ListSectorsQuery = z.infer<typeof listSectorsQuerySchema>;
export type CreateSectorBody = z.infer<typeof createSectorBodySchema>;
export type UpdateSectorBody = z.infer<typeof updateSectorBodySchema>;
export type UpdateSectorStatusBody = z.infer<typeof updateSectorStatusBodySchema>;
