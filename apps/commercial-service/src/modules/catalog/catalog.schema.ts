import { z } from "zod";

export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);
export const articleStatusSchema = z.enum(["ACTIF", "INACTIF", "OBSOLETE"]);
export const stockManagementModeSchema = z.enum(["NON_STOCKE", "QUANTITE", "SERIE"]);
export const negativeStockPolicySchema = z.enum(["HERITE_TENANT", "BLOQUE", "ALERTE", "AUTORISE"]);

const DECIMAL_2_REGEX = /^\d{1,3}(\.\d{1,2})?$/;
const DECIMAL_3_NON_NEG_REGEX = /^\d{1,9}(\.\d{1,3})?$/;

function normalizeFixedDecimal3(raw: string): string {
  const trimmed = raw.trim();
  const [intPart = "0", fracPart = ""] = trimmed.split(".");
  const normalizedInt = intPart.replace(/^0+(?=\d)/, "") || "0";
  return `${normalizedInt}.${fracPart.padEnd(3, "0")}`;
}

const nonNegativeQty3Schema = z.preprocess(
  (val: unknown) => {
    if (val === "" || val === null || val === undefined) return null;
    if (typeof val === "number" && Number.isFinite(val)) return String(val);
    if (typeof val === "string") return val.trim();
    return val;
  },
  z
    .string()
    .regex(DECIMAL_3_NON_NEG_REGEX, "Quantity threshold must be >= 0 with at most 3 decimals")
    .transform((v) => normalizeFixedDecimal3(v))
    .nullable()
);

function toDecimalString(val: unknown): unknown {
  if (typeof val === "number" && Number.isFinite(val)) {
    return String(val);
  }
  if (typeof val === "string") {
    return val.trim();
  }
  return val;
}

export function normalizeFixedDecimal(raw: string, decimals: 2): string {
  const trimmed = raw.trim();
  const [intPart = "0", fracPart = ""] = trimmed.split(".");
  const normalizedInt = intPart.replace(/^0+(?=\d)/, "") || "0";
  return `${normalizedInt}.${fracPart.padEnd(decimals, "0")}`;
}

export function isPercentInRange(raw: string): boolean {
  if (!DECIMAL_2_REGEX.test(raw)) return false;
  const [intPart = "0", fracPart = ""] = raw.split(".");
  const scaled = BigInt(intPart) * 100n + BigInt(fracPart.padEnd(2, "0"));
  return scaled >= 0n && scaled <= 10_000n;
}

const percentSchema = z.preprocess(
  toDecimalString,
  z
    .string()
    .refine(isPercentInRange, "Percentage must be between 0.00 and 100.00 with at most 2 decimals")
    .transform((v) => normalizeFixedDecimal(v, 2))
);

export const catalogIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const catalogTreeQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  nature_id: z.string().uuid().optional(),
  statut: articleStatusSchema.optional()
});

export const listFamiliesQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  nature_id: z.string().uuid().optional(),
  statut: activeStatusSchema.optional()
});

export const createFamilyBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,20}$/, "Code must be 2-20 alphanumeric, '_' or '-' characters"),
  libelle_fr: z.string().trim().min(2).max(120),
  libelle_ar: z.string().trim().max(120).nullable().optional(),
  nature_id: z.string().uuid(),
  tva_defaut_id: z.string().uuid(),
  compte_produit: z
    .string()
    .trim()
    .regex(/^\d{6,12}$/, "compte_produit must contain 6 to 12 digits"),
  axe_analytique_code: z.string().trim().max(30).nullable().optional()
});

export const updateFamilyBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,20}$/, "Code must be 2-20 alphanumeric, '_' or '-' characters")
    .optional(),
  libelle_fr: z.string().trim().min(2).max(120).optional(),
  libelle_ar: z.string().trim().max(120).nullable().optional(),
  nature_id: z.string().uuid().optional(),
  tva_defaut_id: z.string().uuid().optional(),
  compte_produit: z
    .string()
    .trim()
    .regex(/^\d{6,12}$/, "compte_produit must contain 6 to 12 digits")
    .optional(),
  axe_analytique_code: z.string().trim().max(30).nullable().optional(),
  version_lock: z.number().int().min(1).optional()
});

export const updateActiveStatusBodySchema = z.object({
  statut: activeStatusSchema,
  version_lock: z.number().int().min(1).optional()
});

export const listSubFamiliesQuerySchema = z.object({
  famille_id: z.string().uuid().optional(),
  statut: activeStatusSchema.optional(),
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional()
});

export const createSubFamilyBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,20}$/, "Code must be 2-20 alphanumeric, '_' or '-' characters"),
  famille_id: z.string().uuid(),
  parent_sous_famille_id: z.string().uuid().nullable().optional(),
  libelle_fr: z.string().trim().min(2).max(120),
  libelle_ar: z.string().trim().max(120).nullable().optional(),
  remise_max_pct: percentSchema.nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional()
});

export const updateSubFamilyBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,20}$/, "Code must be 2-20 alphanumeric, '_' or '-' characters")
    .optional(),
  famille_id: z.string().uuid().optional(),
  parent_sous_famille_id: z.string().uuid().nullable().optional(),
  libelle_fr: z.string().trim().min(2).max(120).optional(),
  libelle_ar: z.string().trim().max(120).nullable().optional(),
  remise_max_pct: percentSchema.nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  version_lock: z.number().int().min(1).optional()
});

export const articleCharacteristicInputSchema = z.object({
  type_caracteristique_id: z.string().uuid(),
  valeur_texte: z.string().trim().max(255).nullable().optional(),
  valeur_vocabulaire_id: z.string().uuid().nullable().optional()
});

export type ArticleCharacteristicInput = z.infer<typeof articleCharacteristicInputSchema>;

export const listItemsQuerySchema = z.object({
  famille_id: z.string().uuid().optional(),
  sous_famille_id: z.string().uuid().optional(),
  marque_id: z.string().uuid().optional(),
  modele_id: z.string().uuid().optional(),
  statut: articleStatusSchema.optional(),
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional()
});

export const createItemBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters"),
  type_article_id: z.string().uuid(),
  marque_id: z.string().uuid().nullable().optional(),
  modele_id: z.string().uuid().nullable().optional(),
  designation_fr: z.string().trim().min(2).max(200),
  designation_ar: z.string().trim().max(200).nullable().optional(),
  famille_id: z.string().uuid(),
  sous_famille_id: z.string().uuid(),
  unite_id: z.string().uuid(),
  type_entite_indexation_id: z.string().uuid().nullable().optional(),
  soumis_fodec: z.boolean().default(false),
  prix_verrouille_facture: z.boolean().default(true),
  elements_lies_ids: z.array(z.string().uuid()).default([]),
  caracteristiques: z.array(articleCharacteristicInputSchema).default([]),
  mode_gestion_stock: stockManagementModeSchema.default("NON_STOCKE"),
  politique_stock_negatif: negativeStockPolicySchema.default("HERITE_TENANT"),
  seuil_alerte_stock: nonNegativeQty3Schema.optional(),
  stock_securite: nonNegativeQty3Schema.optional()
});

export const updateItemBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters")
    .optional(),
  type_article_id: z.string().uuid().optional(),
  marque_id: z.string().uuid().nullable().optional(),
  modele_id: z.string().uuid().nullable().optional(),
  designation_fr: z.string().trim().min(2).max(200).optional(),
  designation_ar: z.string().trim().max(200).nullable().optional(),
  famille_id: z.string().uuid().optional(),
  sous_famille_id: z.string().uuid().optional(),
  unite_id: z.string().uuid().optional(),
  type_entite_indexation_id: z.string().uuid().nullable().optional(),
  soumis_fodec: z.boolean().optional(),
  prix_verrouille_facture: z.boolean().optional(),
  elements_lies_ids: z.array(z.string().uuid()).optional(),
  caracteristiques: z.array(articleCharacteristicInputSchema).optional(),
  mode_gestion_stock: stockManagementModeSchema.optional(),
  politique_stock_negatif: negativeStockPolicySchema.optional(),
  seuil_alerte_stock: nonNegativeQty3Schema.optional(),
  stock_securite: nonNegativeQty3Schema.optional(),
  version_lock: z.number().int().min(1).optional()
});

export const updateItemStatusBodySchema = z.object({
  statut: articleStatusSchema,
  version_lock: z.number().int().min(1).optional()
});

export type CatalogIdParams = z.infer<typeof catalogIdParamsSchema>;
export type CatalogTreeQuery = z.infer<typeof catalogTreeQuerySchema>;
export type ListFamiliesQuery = z.infer<typeof listFamiliesQuerySchema>;
export type CreateFamilyBody = z.infer<typeof createFamilyBodySchema>;
export type UpdateFamilyBody = z.infer<typeof updateFamilyBodySchema>;
export type UpdateActiveStatusBody = z.infer<typeof updateActiveStatusBodySchema>;
export type ListSubFamiliesQuery = z.infer<typeof listSubFamiliesQuerySchema>;
export type CreateSubFamilyBody = z.infer<typeof createSubFamilyBodySchema>;
export type UpdateSubFamilyBody = z.infer<typeof updateSubFamilyBodySchema>;
export type ListItemsQuery = z.infer<typeof listItemsQuerySchema>;
export type CreateItemBody = z.infer<typeof createItemBodySchema>;
export type UpdateItemBody = z.infer<typeof updateItemBodySchema>;
export type UpdateItemStatusBody = z.infer<typeof updateItemStatusBodySchema>;
