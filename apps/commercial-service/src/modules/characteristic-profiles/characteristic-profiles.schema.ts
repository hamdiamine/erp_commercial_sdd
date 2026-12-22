import { z } from "zod";

export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);
export type ActiveStatus = z.infer<typeof activeStatusSchema>;

export const characteristicProfileIdParamsSchema = z.object({
  id: z.string().uuid()
});
export type CharacteristicProfileIdParams = z.infer<typeof characteristicProfileIdParamsSchema>;

export const listCharacteristicProfilesQuerySchema = z.object({
  type_article_id: z.string().uuid().optional(),
  typeArticleId: z.string().uuid().optional(),
  marque_id: z.string().uuid().optional(),
  marqueId: z.string().uuid().optional(),
  modele_id: z.string().uuid().optional(),
  modeleId: z.string().uuid().optional(),
  statut: activeStatusSchema.optional(),
  q: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});
export type ListCharacteristicProfilesQuery = z.infer<typeof listCharacteristicProfilesQuerySchema>;

export const resolveCharacteristicProfileQuerySchema = z
  .object({
    typeArticleId: z.string().uuid().optional(),
    type_article_id: z.string().uuid().optional(),
    marqueId: z.string().uuid().optional(),
    marque_id: z.string().uuid().optional(),
    modeleId: z.string().uuid().optional(),
    modele_id: z.string().uuid().optional()
  })
  .refine((data) => Boolean(data.typeArticleId ?? data.type_article_id), {
    message: "typeArticleId is required",
    path: ["typeArticleId"]
  });
export type ResolveCharacteristicProfileQuery = z.infer<
  typeof resolveCharacteristicProfileQuerySchema
>;

export const characteristicProfileLineInputSchema = z.object({
  type_caracteristique_id: z.string().uuid(),
  saisie_libre: z.boolean().default(true),
  type_vocabulaire_id: z.string().uuid().nullable().optional(),
  obligatoire: z.boolean().default(false),
  ordre_affichage: z.number().int().min(0).default(0),
  unite_affichage: z.string().trim().max(20).nullable().optional(),
  inclure_designation_pdf: z.boolean().default(false)
});
export type CharacteristicProfileLineInput = z.infer<typeof characteristicProfileLineInputSchema>;

export const createCharacteristicProfileBodySchema = z.object({
  type_article_id: z.string().uuid(),
  marque_id: z.string().uuid().nullable().optional(),
  modele_id: z.string().uuid().nullable().optional(),
  heriter_parent: z.boolean().default(true),
  lignes: z.array(characteristicProfileLineInputSchema).default([])
});
export type CreateCharacteristicProfileBody = z.infer<
  typeof createCharacteristicProfileBodySchema
>;

export const updateCharacteristicProfileBodySchema = z.object({
  type_article_id: z.string().uuid().optional(),
  marque_id: z.string().uuid().nullable().optional(),
  modele_id: z.string().uuid().nullable().optional(),
  heriter_parent: z.boolean().optional(),
  lignes: z.array(characteristicProfileLineInputSchema).optional(),
  version_lock: z.number().int().min(1).optional()
});
export type UpdateCharacteristicProfileBody = z.infer<
  typeof updateCharacteristicProfileBodySchema
>;

export const updateCharacteristicProfileStatusBodySchema = z.object({
  statut: activeStatusSchema,
  version_lock: z.number().int().min(1).optional()
});
export type UpdateCharacteristicProfileStatusBody = z.infer<
  typeof updateCharacteristicProfileStatusBodySchema
>;
