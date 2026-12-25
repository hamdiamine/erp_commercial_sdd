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

export const supplierCreditNoteStatusSchema = z.enum([
  "BROUILLON",
  "VALIDEE",
  "ANNULEE"
]);

export const supplierCreditNoteLineInputSchema = z.object({
  facture_ligne_id: z.string().uuid().nullable().optional(),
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

export const createSupplierCreditNoteBodySchema = z.object({
  fournisseur_id: z.string().uuid(),
  facture_origine_id: z.string().uuid().nullable().optional(),
  numero_avoir_fournisseur: z.string().trim().max(60).nullable().optional(),
  date_avoir: isoDateSchema,
  motif: z.string().trim().min(3).max(1000),
  retour_stock: z.boolean().default(false),
  depot_id: z.string().uuid().nullable().optional(),
  rembourser_timbre: z.boolean().default(false),
  vat_suspension_applied: z.boolean().optional(),
  vat_suspension_cert_number: z.string().trim().max(80).nullable().optional(),
  vat_suspension_po_ref: z.string().trim().max(80).nullable().optional(),
  lignes: z.array(supplierCreditNoteLineInputSchema).min(1)
});

export const updateSupplierCreditNoteBodySchema = createSupplierCreditNoteBodySchema.extend({
  version_lock: z.number().int().positive().optional()
});

export const supplierCreditNoteIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listSupplierCreditNotesQuerySchema = z.object({
  fournisseur_id: z.string().uuid().optional(),
  facture_origine_id: z.string().uuid().optional(),
  statut: supplierCreditNoteStatusSchema.optional(),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export type SupplierCreditNoteLineInput = z.infer<typeof supplierCreditNoteLineInputSchema>;
export type CreateSupplierCreditNoteBody = z.infer<typeof createSupplierCreditNoteBodySchema>;
export type UpdateSupplierCreditNoteBody = z.infer<typeof updateSupplierCreditNoteBodySchema>;
export type SupplierCreditNoteIdParams = z.infer<typeof supplierCreditNoteIdParamsSchema>;
export type ListSupplierCreditNotesQuery = z.infer<typeof listSupplierCreditNotesQuerySchema>;
