import { z } from "zod";

export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);
export type ActiveStatus = z.infer<typeof activeStatusSchema>;

export const vocabularyIdParamsSchema = z.object({
  id: z.string().uuid()
});

export type VocabularyIdParams = z.infer<typeof vocabularyIdParamsSchema>;

export const vocabularyChildParamsSchema = z.object({
  id: z.string().uuid(),
  childId: z.string().uuid()
});

export type VocabularyChildParams = z.infer<typeof vocabularyChildParamsSchema>;

export const listVocabulariesQuerySchema = z.object({
  type_vocabulaire_id: z.string().uuid().optional(),
  statut: activeStatusSchema.optional(),
  search: z.string().trim().max(150).optional()
});

export type ListVocabulariesQuery = z.infer<typeof listVocabulariesQuerySchema>;

export const listVocabularyChildrenQuerySchema = z.object({
  type_code: z.string().trim().min(1).max(40).optional(),
  statut: activeStatusSchema.optional()
});

export type ListVocabularyChildrenQuery = z.infer<typeof listVocabularyChildrenQuerySchema>;

const vocabularyCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{2,40}$/, "Code must be 2-40 characters (A-Z, 0-9, _, -)");

export const createVocabularyBodySchema = z.object({
  type_vocabulaire_id: z.string().uuid(),
  code: vocabularyCodeSchema,
  libelle_fr: z.string().trim().min(2).max(150),
  libelle_ar: z.string().trim().max(150).nullable().optional(),
  ordre_affichage: z.number().int().min(0).default(0)
});

export type CreateVocabularyBody = z.infer<typeof createVocabularyBodySchema>;

export const updateVocabularyBodySchema = z.object({
  code: vocabularyCodeSchema.optional(),
  libelle_fr: z.string().trim().min(2).max(150).optional(),
  libelle_ar: z.string().trim().max(150).nullable().optional(),
  ordre_affichage: z.number().int().min(0).optional(),
  version_lock: z.number().int().min(1).optional()
});

export type UpdateVocabularyBody = z.infer<typeof updateVocabularyBodySchema>;

export const updateVocabularyStatusBodySchema = z.object({
  statut: activeStatusSchema,
  version_lock: z.number().int().min(1).optional()
});

export type UpdateVocabularyStatusBody = z.infer<typeof updateVocabularyStatusBodySchema>;

export const associateVocabularyChildrenBodySchema = z.object({
  childIds: z.array(z.string().uuid()).min(1)
});

export type AssociateVocabularyChildrenBody = z.infer<typeof associateVocabularyChildrenBodySchema>;
