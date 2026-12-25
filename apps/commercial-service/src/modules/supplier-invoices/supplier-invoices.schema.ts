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

export const supplierInvoiceStatusSchema = z.enum([
  "BROUILLON",
  "VALIDEE",
  "PARTIELLEMENT_REGLEE",
  "REGLEE",
  "ANNULEE"
]);

export const supplierInvoiceLineInputSchema = z.object({
  br_ligne_id: z.string().uuid().nullable().optional(),
  commande_ligne_id: z.string().uuid().nullable().optional(),
  article_id: z.string().uuid().nullable().optional(),
  designation_fr: z.string().trim().min(1).max(200).optional(),
  designation_ar: z.string().trim().max(200).nullable().optional(),
  unite_code: z.string().trim().min(1).max(40).optional(),
  quantite: decimal3PositiveSchema,
  prix_unitaire_ht: decimal3NonNegativeSchema.optional(),
  discount_type: z.enum(["NONE", "PERCENT", "FIXED"]).optional(),
  taux_remise_pct: percentSchema.optional(),
  remise_fixe_tnd: decimal3NonNegativeSchema.optional(),
  soumis_fodec: z.boolean().optional(),
  tva_id: z.string().uuid().optional()
});

export const createSupplierInvoiceBodySchema = z.object({
  fournisseur_id: z.string().uuid(),
  numero_facture_fournisseur: z.string().trim().min(1).max(60),
  commande_id: z.string().uuid().nullable().optional(),
  depot_id: z.string().uuid().nullable().optional(),
  date_facture: isoDateSchema,
  date_echeance: isoDateSchema.nullable().optional(),
  timbre_fiscal_applique: z.boolean().default(true),
  vat_suspension_applied: z.boolean().optional(),
  vat_suspension_cert_number: z.string().trim().max(80).nullable().optional(),
  vat_suspension_po_ref: z.string().trim().max(80).nullable().optional(),
  devise: z.string().trim().length(3).default("TND"),
  notes: z.string().trim().max(2000).nullable().optional(),
  lignes: z.array(supplierInvoiceLineInputSchema).min(1)
});

export const updateSupplierInvoiceBodySchema = createSupplierInvoiceBodySchema.extend({
  version_lock: z.number().int().positive().optional()
});

export const supplierInvoiceIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listSupplierInvoicesQuerySchema = z.object({
  fournisseur_id: z.string().uuid().optional(),
  statut: supplierInvoiceStatusSchema.optional(),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export type SupplierInvoiceLineInput = z.infer<typeof supplierInvoiceLineInputSchema>;
export type CreateSupplierInvoiceBody = z.infer<typeof createSupplierInvoiceBodySchema>;
export type UpdateSupplierInvoiceBody = z.infer<typeof updateSupplierInvoiceBodySchema>;
export type SupplierInvoiceIdParams = z.infer<typeof supplierInvoiceIdParamsSchema>;
export type ListSupplierInvoicesQuery = z.infer<typeof listSupplierInvoicesQuerySchema>;
