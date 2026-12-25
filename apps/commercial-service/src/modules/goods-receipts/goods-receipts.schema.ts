import { z } from "zod";

const decimal3PositiveSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,3})?$/, "Must be a valid 3-decimal positive number")
  .refine((v) => Number(v) > 0, "Must be strictly greater than 0");

const decimal3NonNegativeSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,3})?$/, "Must be a valid 3-decimal non-negative number");

const percentSchema = z
  .string()
  .trim()
  .regex(/^\d{1,3}(?:\.\d{1,2})?$/, "Must be a valid percentage")
  .refine((v) => Number(v) >= 0 && Number(v) <= 100, "Must be between 0 and 100");

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

export const goodsReceiptStatusSchema = z.enum([
  "BROUILLON",
  "VALIDE",
  "FACTURE_PARTIELLEMENT",
  "FACTURE",
  "ANNULE"
]);

export const goodsReceiptLineInputSchema = z.object({
  commande_ligne_id: z.string().uuid().nullable().optional(),
  article_id: z.string().uuid().nullable().optional(),
  designation_fr: z.string().trim().min(1).max(200).optional(),
  designation_ar: z.string().trim().max(200).nullable().optional(),
  unite_code: z.string().trim().min(1).max(40).optional(),
  qte_recue: decimal3PositiveSchema,
  prix_unitaire_ht: decimal3NonNegativeSchema.optional(),
  discount_type: z.enum(["NONE", "PERCENT", "FIXED"]).optional(),
  taux_remise_pct: percentSchema.optional(),
  remise_fixe_tnd: decimal3NonNegativeSchema.optional(),
  soumis_fodec: z.boolean().optional(),
  tva_id: z.string().uuid().optional()
});

export const createGoodsReceiptBodySchema = z.object({
  fournisseur_id: z.string().uuid(),
  commande_id: z.string().uuid().nullable().optional(),
  depot_id: z.string().uuid().nullable().optional(),
  date_reception: isoDateSchema,
  reference_bl_fournisseur: z.string().trim().max(80).nullable().optional(),
  vat_suspension_applied: z.boolean().optional(),
  vat_suspension_cert_number: z.string().trim().max(80).nullable().optional(),
  vat_suspension_po_ref: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  lignes: z.array(goodsReceiptLineInputSchema).min(1)
});

export const updateGoodsReceiptBodySchema = createGoodsReceiptBodySchema.extend({
  version_lock: z.number().int().positive().optional()
});

export const goodsReceiptIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listGoodsReceiptsQuerySchema = z.object({
  fournisseur_id: z.string().uuid().optional(),
  commande_id: z.string().uuid().optional(),
  depot_id: z.string().uuid().optional(),
  statut: goodsReceiptStatusSchema.optional(),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export type GoodsReceiptLineInput = z.infer<typeof goodsReceiptLineInputSchema>;
export type CreateGoodsReceiptBody = z.infer<typeof createGoodsReceiptBodySchema>;
export type UpdateGoodsReceiptBody = z.infer<typeof updateGoodsReceiptBodySchema>;
export type GoodsReceiptIdParams = z.infer<typeof goodsReceiptIdParamsSchema>;
export type ListGoodsReceiptsQuery = z.infer<typeof listGoodsReceiptsQuerySchema>;
