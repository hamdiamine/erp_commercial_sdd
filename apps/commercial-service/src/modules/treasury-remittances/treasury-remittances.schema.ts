import { z } from "zod";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format de date attendu : YYYY-MM-DD");

const tndNonNegativeAmountSchema = z
  .string()
  .regex(/^\d+\.\d{3}$/, "Le montant doit être au format exact TND à 3 décimales (ex. 0.000)")
  .refine((val) => {
    const [i = "0", f = "000"] = val.split(".");
    return BigInt(i) * 1000n + BigInt(f) >= 0n;
  }, "Le montant doit être supérieur ou égal à 0.000");

export const remittanceTypeSchema = z.enum(["CHEQUE", "EFFET_ENCAISSEMENT", "EFFET_ESCOMPTE"]);
export const remittanceStatusSchema = z.enum(["BROUILLON", "REMIS", "CLOTURE"]);
export const portfolioTabStatusSchema = z.enum([
  "EN_PORTEFEUILLE",
  "REMIS_EN_BANQUE",
  "IMPAYE",
  "REGULARISE",
  "ENCAISSE",
  "TOUS"
]);
export const dueFilterSchema = z.enum(["ALL", "DUE_TODAY", "THIS_WEEK", "OVERDUE"]);

export const remittanceIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listPortfolioQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  statut: portfolioTabStatusSchema.default("EN_PORTEFEUILLE"),
  mode_reglement: z.enum(["CHEQUE", "EFFET_TRAITE"]).optional(),
  due_filter: dueFilterSchema.optional(),
  date_echeance_debut: isoDateSchema.optional(),
  date_echeance_fin: isoDateSchema.optional(),
  client_id: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  banque_emettrice: z.string().trim().max(120).optional(),
  search: z.string().trim().max(120).optional(),
  q: z.string().trim().max(120).optional()
});

export const listRemittancesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  statut: remittanceStatusSchema.optional(),
  compte_banque_id: z.string().uuid().optional()
});

export const createRemittanceBodySchema = z.object({
  compte_banque_id: z.string().uuid(),
  type_bordereau: remittanceTypeSchema,
  date_remise: isoDateSchema,
  notes: z.string().trim().max(2000).nullable().optional(),
  payment_ids: z.array(z.string().uuid()).min(1, "Sélectionnez au moins une pièce")
});

export const batchClearRemittanceBodySchema = z.object({
  date_encaissement: isoDateSchema,
  payment_ids: z.array(z.string().uuid()).min(1).optional(),
  frais_bancaires_tnd: tndNonNegativeAmountSchema.default("0.000")
});

export const remittancePdfQuerySchema = z.object({
  lang: z.enum(["fr", "ar"]).default("fr")
});

export type RemittanceIdParams = z.infer<typeof remittanceIdParamsSchema>;
export type ListPortfolioQuery = z.infer<typeof listPortfolioQuerySchema>;
export type ListRemittancesQuery = z.infer<typeof listRemittancesQuerySchema>;
export type CreateRemittanceBody = z.infer<typeof createRemittanceBodySchema>;
export type BatchClearRemittanceBody = z.infer<typeof batchClearRemittanceBodySchema>;
export type RemittancePdfQuery = z.infer<typeof remittancePdfQuerySchema>;
