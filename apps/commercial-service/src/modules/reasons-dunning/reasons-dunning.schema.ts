import { z } from "zod";

export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);

export const reasonUsageCategorySchema = z.enum([
  "MOTIF_RECLAMATION",
  "MOTIF_SOLDE_CMD",
  "MOTIF_REJET",
  "ACTION_RECOUVREMENT",
  "RESULTAT_RECOUVREMENT"
]);

export const triggerModeSchema = z.enum(["AUTOMATIQUE", "CALENDAIRE", "MANUEL"]);

export const reasonActionIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listReasonsDunningQuerySchema = z.object({
  categorie_usage: reasonUsageCategorySchema.optional(),
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  statut: activeStatusSchema.optional()
});

export const createReasonActionBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters"),
  categorie_usage: reasonUsageCategorySchema,
  libelle_fr: z.string().trim().min(2).max(150),
  libelle_ar: z.string().trim().max(150).nullable().optional(),
  mode_declenchement: triggerModeSchema.optional().default("MANUEL"),
  delai_apres_echeance_j: z.number().int().min(1).nullable().optional(),
  ordre_escalade: z.number().int().min(1).nullable().optional(),
  modele_message_code: z.string().trim().max(60).nullable().optional()
});

export const updateReasonActionBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters")
    .optional(),
  categorie_usage: reasonUsageCategorySchema.optional(),
  libelle_fr: z.string().trim().min(2).max(150).optional(),
  libelle_ar: z.string().trim().max(150).nullable().optional(),
  mode_declenchement: triggerModeSchema.optional(),
  delai_apres_echeance_j: z.number().int().min(1).nullable().optional(),
  ordre_escalade: z.number().int().min(1).nullable().optional(),
  modele_message_code: z.string().trim().max(60).nullable().optional(),
  version_lock: z.number().int().min(1).optional()
});

export const updateReasonActionStatusBodySchema = z.object({
  statut: activeStatusSchema,
  version_lock: z.number().int().min(1).optional()
});

export type ReasonActionIdParams = z.infer<typeof reasonActionIdParamsSchema>;
export type ListReasonsDunningQuery = z.infer<typeof listReasonsDunningQuerySchema>;
export type CreateReasonActionBody = z.infer<typeof createReasonActionBodySchema>;
export type UpdateReasonActionBody = z.infer<typeof updateReasonActionBodySchema>;
export type UpdateReasonActionStatusBody = z.infer<typeof updateReasonActionStatusBodySchema>;
