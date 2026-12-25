import { z } from "zod";

export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);
export const supplierCategorySchema = z.enum(["LOCAL", "ETRANGER", "ETAT", "AUTRE"]);
export const supplierVatRegimeSchema = z.enum(["ASSUJETTI", "NON_ASSUJETTI", "SUSPENSION"]);

export const supplierIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listSuppliersQuerySchema = z.object({
  search: z.string().trim().min(1).max(120).optional(),
  q: z.string().trim().min(1).max(120).optional(),
  categorie_fournisseur: supplierCategorySchema.optional(),
  regime_tva: supplierVatRegimeSchema.optional(),
  statut: activeStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

const supplierContactSchema = z.object({
  nom: z.string().trim().min(1).max(120),
  fonction: z.string().trim().max(100).optional(),
  telephone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().max(150).optional()
});

export const createSupplierBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters"),
  raison_sociale: z.string().trim().min(2).max(200),
  matricule_fiscal: z.string().trim().max(30).nullable().optional(),
  registre_rne: z.string().trim().max(40).nullable().optional(),
  categorie_fournisseur: supplierCategorySchema.default("LOCAL"),
  regime_tva: supplierVatRegimeSchema.default("ASSUJETTI"),
  delai_paiement_jours: z.coerce.number().int().min(0).max(365).default(30),
  devise_defaut: z
    .string()
    .trim()
    .length(3)
    .transform((v) => v.toUpperCase())
    .default("TND"),
  modalite_paiement_id: z.string().uuid().nullable().optional(),
  email: z
    .union([z.string().trim().email().max(150), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  telephone: z.string().trim().max(30).nullable().optional(),
  adresse: z.string().trim().max(1000).nullable().optional(),
  ville: z.string().trim().max(100).nullable().optional(),
  code_postal: z.string().trim().max(20).nullable().optional(),
  pays: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  contacts_json: z.array(supplierContactSchema).default([])
});

export const updateSupplierBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters")
    .optional(),
  raison_sociale: z.string().trim().min(2).max(200).optional(),
  matricule_fiscal: z.string().trim().max(30).nullable().optional(),
  registre_rne: z.string().trim().max(40).nullable().optional(),
  categorie_fournisseur: supplierCategorySchema.optional(),
  regime_tva: supplierVatRegimeSchema.optional(),
  delai_paiement_jours: z.coerce.number().int().min(0).max(365).optional(),
  devise_defaut: z
    .string()
    .trim()
    .length(3)
    .transform((v) => v.toUpperCase())
    .optional(),
  modalite_paiement_id: z.string().uuid().nullable().optional(),
  email: z
    .union([z.string().trim().email().max(150), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  telephone: z.string().trim().max(30).nullable().optional(),
  adresse: z.string().trim().max(1000).nullable().optional(),
  ville: z.string().trim().max(100).nullable().optional(),
  code_postal: z.string().trim().max(20).nullable().optional(),
  pays: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  contacts_json: z.array(supplierContactSchema).optional(),
  version_lock: z.number().int().min(1).optional()
});

export const updateSupplierStatusBodySchema = z.object({
  statut: activeStatusSchema,
  version_lock: z.number().int().min(1).optional()
});

export type SupplierIdParams = z.infer<typeof supplierIdParamsSchema>;
export type ListSuppliersQuery = z.infer<typeof listSuppliersQuerySchema>;
export type CreateSupplierBody = z.infer<typeof createSupplierBodySchema>;
export type UpdateSupplierBody = z.infer<typeof updateSupplierBodySchema>;
export type UpdateSupplierStatusBody = z.infer<typeof updateSupplierStatusBodySchema>;
