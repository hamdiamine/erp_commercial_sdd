import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_QUANTITY_REGEX = /^\d+(\.\d{1,3})?$/;
const TND_AMOUNT_REGEX = /^\d+\.\d{3}$/;

export const quoteStatusEnumSchema = z.enum([
  "EN_COURS",
  "EN_VALIDATION",
  "VALIDE",
  "REJETE",
  "EXPIRE",
  "CONVERTI_PARTIELLEMENT",
  "CONVERTI"
]);

export const lineDiscountTypeEnumSchema = z.enum(["NONE", "PERCENT", "FIXED"]);

export const quoteIdParamsSchema = z.object({
  id: z.string().uuid()
});

const booleanQuerySchema = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((v) => v === true || v === "true" || v === "1")
  .optional();

export const listQuotesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  search: z.string().trim().max(120).optional(),
  statut: quoteStatusEnumSchema.optional(),
  client_id: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  date_from: z.string().regex(ISO_DATE_REGEX).optional(),
  dateFrom: z.string().regex(ISO_DATE_REGEX).optional(),
  date_to: z.string().regex(ISO_DATE_REGEX).optional(),
  dateTo: z.string().regex(ISO_DATE_REGEX).optional(),
  convertiblesOnly: booleanQuerySchema,
  convertibles_only: booleanQuerySchema
});

export const quoteLineInputSchema = z
  .object({
    article_id: z.string().uuid(),
    designation_complementaire: z.string().trim().max(300).nullable().optional(),
    quantite: z
      .string()
      .regex(DECIMAL_QUANTITY_REGEX, "Quantité décimale positive attendue (max 3 décimales)"),
    prix_unitaire_ht: z
      .string()
      .regex(TND_AMOUNT_REGEX, "Montant TND attendu avec 3 décimales (millimes)")
      .optional(),
    discount_type: lineDiscountTypeEnumSchema.default("PERCENT"),
    taux_remise_pct: z.coerce.number().min(0).max(100).default(0),
    remise_fixe_tnd: z
      .string()
      .regex(TND_AMOUNT_REGEX, "Montant TND attendu avec 3 décimales (millimes)")
      .optional(),
    tva_id: z.string().uuid().optional()
  })
  .strict();

export const createQuoteBodySchema = z
  .object({
    client_id: z.string().uuid(),
    date_devis: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD"),
    duree_validite_jours: z.coerce.number().int().min(1).max(3650).default(30),
    date_livraison_prevue: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD"),
    modalite_paiement_id: z.string().uuid(),
    commercial_user_id: z.string().uuid().optional(),
    convertir_fiche_tarif: z.boolean().default(false),
    notes: z.string().trim().max(4000).nullable().optional(),
    lignes: z.array(quoteLineInputSchema).min(1, "Un devis doit contenir au moins une ligne")
  })
  .strict();

export const updateQuoteBodySchema = z
  .object({
    date_devis: z.string().regex(ISO_DATE_REGEX).optional(),
    duree_validite_jours: z.coerce.number().int().min(1).max(3650).optional(),
    date_livraison_prevue: z.string().regex(ISO_DATE_REGEX).optional(),
    modalite_paiement_id: z.string().uuid().optional(),
    convertir_fiche_tarif: z.boolean().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    lignes: z.array(quoteLineInputSchema).min(1).optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export const rejectQuoteBodySchema = z
  .object({
    motif_rejet_id: z.string().uuid("Le motif de rejet est obligatoire"),
    commentaire: z.string().trim().max(1000).nullable().optional()
  })
  .strict();

export const unlockExpiredQuoteBodySchema = z
  .object({
    motif: z.string().trim().max(1000).optional(),
    motif_deblocage_expiration: z.string().trim().max(1000).optional()
  })
  .strict()
  .refine(
    (data) => {
      const value = (data.motif ?? data.motif_deblocage_expiration ?? "").trim();
      return value.length >= 10;
    },
    {
      message: "Le motif de déblocage doit contenir au moins 10 caractères",
      path: ["motif"]
    }
  );

export const quotePdfQuerySchema = z.object({
  lang: z.enum(["fr", "ar"]).default("fr")
});

export type QuoteIdParams = z.infer<typeof quoteIdParamsSchema>;
export type ListQuotesQuery = z.infer<typeof listQuotesQuerySchema>;
export type QuoteLineInput = z.infer<typeof quoteLineInputSchema>;
export type CreateQuoteBody = z.infer<typeof createQuoteBodySchema>;
export type UpdateQuoteBody = z.infer<typeof updateQuoteBodySchema>;
export type RejectQuoteBody = z.infer<typeof rejectQuoteBodySchema>;
export type UnlockExpiredQuoteBody = z.infer<typeof unlockExpiredQuoteBodySchema>;
export type QuotePdfQuery = z.infer<typeof quotePdfQuerySchema>;
