import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_QTY_REGEX = /^\d+(\.\d{1,3})?$/;
const DECIMAL_TND_REGEX = /^\d+(\.\d{1,3})?$/;
const DECIMAL_PCT_REGEX = /^\d{1,3}(\.\d{1,2})?$/;

const isoDateString = z
  .string()
  .regex(ISO_DATE_REGEX, "Format de date attendu : YYYY-MM-DD");

const positiveQtyString = z
  .string()
  .regex(DECIMAL_QTY_REGEX, "Quantité invalide (max 3 décimales)")
  .refine((v) => Number(v) > 0, "La quantité doit être strictement positive");

const nonNegativeTndString = z
  .string()
  .regex(DECIMAL_TND_REGEX, "Montant TND invalide (max 3 décimales)");

const positiveTndString = z
  .string()
  .regex(DECIMAL_TND_REGEX, "Montant TND invalide (max 3 décimales)")
  .refine((v) => Number(v) > 0, "Le montant imputé doit être strictement positif");

const percentString = z
  .string()
  .regex(DECIMAL_PCT_REGEX, "Pourcentage invalide (0..100, max 2 décimales)")
  .refine((v) => Number(v) >= 0 && Number(v) <= 100, "Pourcentage hors bornes [0, 100]");

export const creditNoteIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const fromInvoiceParamsSchema = z.object({
  invoiceId: z.string().uuid()
});

export const creditNotePdfQuerySchema = z.object({
  lang: z.enum(["fr", "ar"]).default("fr")
});

export const listCreditNotesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  search: z.string().trim().max(120).optional(),
  statut: z.enum(["EN_COURS", "EN_VALIDATION", "VALIDEE", "ANNULEE"]).optional(),
  typeAvoir: z.enum(["FULL", "PARTIAL"]).optional(),
  clientId: z.string().uuid().optional(),
  client_id: z.string().uuid().optional(),
  dateFrom: isoDateString.optional(),
  dateTo: isoDateString.optional()
});

export const creditNoteAllocationInputSchema = z.object({
  facture_id: z.string().uuid(),
  montant_impute_tnd: positiveTndString
});

export const creditNoteLineInputSchema = z.object({
  facture_id: z.string().uuid().nullable().optional(),
  facture_ligne_id: z.string().uuid().nullable().optional(),
  factureLigneId: z.string().uuid().nullable().optional(),
  article_id: z.string().uuid().nullable().optional(),
  code_article_snapshot: z.string().trim().max(30).optional(),
  designation_snapshot_fr: z.string().trim().min(1).max(200).optional(),
  designation_snapshot_ar: z.string().trim().max(200).nullable().optional(),
  designation_complementaire: z.string().trim().max(300).nullable().optional(),
  unite_code_snapshot: z.string().trim().max(40).optional(),
  quantite: positiveQtyString,
  prix_unitaire_ht: nonNegativeTndString,
  discount_type: z.enum(["NONE", "PERCENT", "FIXED"]).default("PERCENT"),
  taux_remise_pct: percentString.default("0.00"),
  remise_fixe_tnd: nonNegativeTndString.default("0.000"),
  soumis_fodec: z.boolean().default(false),
  tva_id: z.string().uuid()
});

export const createCreditNoteBodySchema = z.object({
  client_id: z.string().uuid(),
  date_avoir: isoDateString,
  type_avoir: z.enum(["FULL", "PARTIAL"]).default("PARTIAL"),
  nature_avoir: z.enum(["QUANTITATIF", "FINANCIER"]).default("QUANTITATIF"),
  motif_id: z.string().uuid(),
  commentaire_motif: z.string().trim().max(2000).nullable().optional(),
  rembourser_timbre: z.boolean().optional(),
  reintegrer_stock: z.boolean().optional(),
  reintegrerStock: z.boolean().optional(),
  depot_id: z.string().uuid().nullable().optional(),
  depotId: z.string().uuid().nullable().optional(),
  reouvrir_source_pour_refacturation: z.boolean().optional(),
  reouvrirSourcePourRefacturation: z.boolean().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  allocations: z.array(creditNoteAllocationInputSchema).min(1, "Au moins une facture imputée est requise"),
  lignes: z.array(creditNoteLineInputSchema).min(1, "Au moins une ligne est requise")
});

export const createCreditNoteFromInvoiceBodySchema = z.object({
  type_avoir: z.enum(["FULL", "PARTIAL"]).default("FULL"),
  nature_avoir: z.enum(["QUANTITATIF", "FINANCIER"]).default("QUANTITATIF"),
  date_avoir: isoDateString.optional(),
  motif_id: z.string().uuid(),
  commentaire_motif: z.string().trim().max(2000).nullable().optional(),
  rembourser_timbre: z.boolean().optional(),
  reintegrer_stock: z.boolean().optional(),
  reintegrerStock: z.boolean().optional(),
  depot_id: z.string().uuid().nullable().optional(),
  depotId: z.string().uuid().nullable().optional(),
  reouvrir_source_pour_refacturation: z.boolean().optional(),
  reouvrirSourcePourRefacturation: z.boolean().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  lignes: z
    .array(
      z.object({
        facture_ligne_id: z.string().uuid().optional(),
        factureLigneId: z.string().uuid().optional(),
        quantite: positiveQtyString
      })
    )
    .optional()
});

export const updateCreditNoteBodySchema = z.object({
  date_avoir: isoDateString.optional(),
  type_avoir: z.enum(["FULL", "PARTIAL"]).optional(),
  nature_avoir: z.enum(["QUANTITATIF", "FINANCIER"]).optional(),
  motif_id: z.string().uuid().optional(),
  commentaire_motif: z.string().trim().max(2000).nullable().optional(),
  rembourser_timbre: z.boolean().optional(),
  reintegrer_stock: z.boolean().optional(),
  reintegrerStock: z.boolean().optional(),
  depot_id: z.string().uuid().nullable().optional(),
  depotId: z.string().uuid().nullable().optional(),
  reouvrir_source_pour_refacturation: z.boolean().optional(),
  reouvrirSourcePourRefacturation: z.boolean().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  allocations: z.array(creditNoteAllocationInputSchema).min(1).optional(),
  lignes: z.array(creditNoteLineInputSchema).min(1).optional(),
  version_lock: z.number().int().min(1).optional()
});

export const reopenCreditNoteSourcesBodySchema = z.object({
  motif: z
    .string()
    .trim()
    .min(10, "Le motif de réouverture des sources doit contenir au moins 10 caractères")
    .max(2000)
});

export type ListCreditNotesQuery = z.infer<typeof listCreditNotesQuerySchema>;
export type CreditNoteAllocationInput = z.infer<typeof creditNoteAllocationInputSchema>;
export type CreditNoteLineInput = z.infer<typeof creditNoteLineInputSchema>;
export type CreateCreditNoteBody = z.infer<typeof createCreditNoteBodySchema>;
export type CreateCreditNoteFromInvoiceBody = z.infer<typeof createCreditNoteFromInvoiceBodySchema>;
export type UpdateCreditNoteBody = z.infer<typeof updateCreditNoteBodySchema>;
export type ReopenCreditNoteSourcesBody = z.infer<typeof reopenCreditNoteSourcesBodySchema>;
