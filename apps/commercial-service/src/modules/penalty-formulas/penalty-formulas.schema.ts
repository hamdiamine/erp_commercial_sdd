import { z } from "zod";

const CODE_REGEX = /^[A-Z0-9_-]{2,30}$/;
const DECIMAL_TND_REGEX = /^\d+(?:\.\d{1,3})?$/;

const numericPercentSchema = z.union([z.number(), z.string()]).transform((val, ctx) => {
  const num = typeof val === "number" ? val : Number(val.trim());
  if (!Number.isFinite(num)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Nombre invalide" });
    return z.NEVER;
  }
  return num;
});

const tndAmountInputSchema = z
  .string()
  .trim()
  .regex(DECIMAL_TND_REGEX, "Montant TND invalide (ex. 10000.000)");

export const penaltyFormulaIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listPenaltyFormulasQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  statut: z.enum(["ACTIF", "INACTIF"]).optional()
});

export const createPenaltyFormulaBodySchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => CODE_REGEX.test(v), {
        message: "Code invalide (2-30 caractères alphanumériques, _ ou -)"
      }),
    intitule: z.string().trim().min(2).max(120),
    expression: z.string().trim().min(1).max(300),
    taux_fixe_pct: numericPercentSchema
      .refine((v) => v >= 0 && v <= 100, { message: "taux_fixe_pct doit être entre 0 et 100" })
      .optional()
      .default(0.1),
    plafond_pct: numericPercentSchema
      .refine((v) => v >= 0 && v <= 100, { message: "plafond_pct doit être entre 0 et 100" })
      .optional()
      .default(5),
    jours_franchise: z.coerce.number().int().min(0).optional().default(0),
    modifiable_facture: z.boolean().optional().default(true)
  })
  .strict();

export const updatePenaltyFormulaBodySchema = z
  .object({
    intitule: z.string().trim().min(2).max(120).optional(),
    expression: z.string().trim().min(1).max(300).optional(),
    taux_fixe_pct: numericPercentSchema
      .refine((v) => v >= 0 && v <= 100, { message: "taux_fixe_pct doit être entre 0 et 100" })
      .optional(),
    plafond_pct: numericPercentSchema
      .refine((v) => v >= 0 && v <= 100, { message: "plafond_pct doit être entre 0 et 100" })
      .optional(),
    jours_franchise: z.coerce.number().int().min(0).optional(),
    modifiable_facture: z.boolean().optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export const updatePenaltyFormulaStatusBodySchema = z
  .object({
    statut: z.enum(["ACTIF", "INACTIF"])
  })
  .strict();

export const simulatePenaltyFormulaBodySchema = z
  .object({
    expression: z.string().trim().min(1).max(300),
    montant_ht_tnd: tndAmountInputSchema,
    montant_ttc_tnd: tndAmountInputSchema.optional(),
    nb_jours_retard: z.coerce.number().int().min(0),
    taux_fixe_pct: numericPercentSchema
      .refine((v) => v >= 0 && v <= 100, { message: "taux_fixe_pct doit être entre 0 et 100" })
      .optional()
      .default(0.1),
    plafond_pct: numericPercentSchema
      .refine((v) => v >= 0 && v <= 100, { message: "plafond_pct doit être entre 0 et 100" })
      .optional()
      .default(5),
    jours_franchise: z.coerce.number().int().min(0).optional().default(0)
  })
  .strict();

export type PenaltyFormulaIdParams = z.infer<typeof penaltyFormulaIdParamsSchema>;
export type ListPenaltyFormulasQuery = z.infer<typeof listPenaltyFormulasQuerySchema>;
export type CreatePenaltyFormulaBody = z.infer<typeof createPenaltyFormulaBodySchema>;
export type UpdatePenaltyFormulaBody = z.infer<typeof updatePenaltyFormulaBodySchema>;
export type UpdatePenaltyFormulaStatusBody = z.infer<typeof updatePenaltyFormulaStatusBodySchema>;
export type SimulatePenaltyFormulaBody = z.infer<typeof simulatePenaltyFormulaBodySchema>;
