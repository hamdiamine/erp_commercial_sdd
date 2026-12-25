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

export const purchaseOrderStatusSchema = z.enum([
  "BROUILLON",
  "VALIDE",
  "RECUE_PARTIELLEMENT",
  "RECUE",
  "SOLDEE",
  "ANNULEE"
]);

export const purchaseOrderLineInputSchema = z.object({
  article_id: z.string().uuid().nullable().optional(),
  designation_fr: z.string().trim().min(1).max(200).optional(),
  designation_ar: z.string().trim().max(200).nullable().optional(),
  unite_code: z.string().trim().min(1).max(40).optional(),
  qte_commandee: decimal3PositiveSchema,
  prix_unitaire_ht: decimal3NonNegativeSchema,
  discount_type: z.enum(["NONE", "PERCENT", "FIXED"]).default("PERCENT"),
  taux_remise_pct: percentSchema.default("0.00"),
  remise_fixe_tnd: decimal3NonNegativeSchema.default("0.000"),
  soumis_fodec: z.boolean().optional(),
  tva_id: z.string().uuid().optional()
});

export const createPurchaseOrderBodySchema = z.object({
  fournisseur_id: z.string().uuid(),
  depot_id: z.string().uuid().nullable().optional(),
  date_commande: isoDateSchema,
  date_livraison_prevue: isoDateSchema.nullable().optional(),
  reference_devis_fournisseur: z.string().trim().max(80).nullable().optional(),
  vat_suspension_applied: z.boolean().optional(),
  vat_suspension_cert_number: z.string().trim().max(80).nullable().optional(),
  vat_suspension_po_ref: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  lignes: z.array(purchaseOrderLineInputSchema).min(1)
});

export const updatePurchaseOrderBodySchema = createPurchaseOrderBodySchema.extend({
  version_lock: z.number().int().positive().optional()
});

export const purchaseOrderIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listPurchaseOrdersQuerySchema = z.object({
  fournisseur_id: z.string().uuid().optional(),
  statut: purchaseOrderStatusSchema.optional(),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const motifActionBodySchema = z.object({
  motif: z.string().trim().min(3).max(500)
});

export type PurchaseOrderLineInput = z.infer<typeof purchaseOrderLineInputSchema>;
export type CreatePurchaseOrderBody = z.infer<typeof createPurchaseOrderBodySchema>;
export type UpdatePurchaseOrderBody = z.infer<typeof updatePurchaseOrderBodySchema>;
export type PurchaseOrderIdParams = z.infer<typeof purchaseOrderIdParamsSchema>;
export type ListPurchaseOrdersQuery = z.infer<typeof listPurchaseOrdersQuerySchema>;
export type MotifActionBody = z.infer<typeof motifActionBodySchema>;
