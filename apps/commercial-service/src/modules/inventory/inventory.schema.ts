import { z } from "zod";
import { normalizeDecimal3, parseScaled3 } from "../../lib/stock-cump.js";

export const MANUAL_STOCK_MOVEMENT_TYPES = [
  "INITIALISATION",
  "CONSOMMATION",
  "AJUSTEMENT_ENTREE",
  "AJUSTEMENT_SORTIE"
] as const;

export const stockMovementTypeSchema = z.enum([
  "INITIALISATION",
  "ENTREE_ACHAT",
  "RETOUR_CLIENT",
  "TRANSFERT_ENTREE",
  "INVENTAIRE_PLUS",
  "ANNULATION_SORTIE",
  "AJUSTEMENT_ENTREE",
  "LIVRAISON",
  "CONSOMMATION",
  "RETOUR_FOURNISSEUR",
  "TRANSFERT_SORTIE",
  "INVENTAIRE_MOINS",
  "ANNULATION_ENTREE",
  "AJUSTEMENT_SORTIE"
]);

export const manualStockMovementTypeSchema = z.enum(MANUAL_STOCK_MOVEMENT_TYPES);

export const stockMovementDirectionSchema = z.enum(["ENTREE", "SORTIE"]);

export const stockSourceDocTypeSchema = z.enum([
  "INITIALIZATION",
  "GOODS_RECEIPT",
  "SUPPLIER_INVOICE",
  "SUPPLIER_CREDIT_NOTE",
  "DELIVERY_NOTE",
  "INVOICE",
  "CREDIT_NOTE",
  "STOCK_TRANSFER",
  "STOCK_INVENTORY",
  "CONSUMPTION",
  "MANUAL_ADJUSTMENT",
  "REVERSAL"
]);

const DECIMAL_3_PATTERN = /^\d+(\.\d{1,3})?$/;

function preprocessDecimal(val: unknown): unknown {
  if (typeof val === "number" && Number.isFinite(val)) return String(val);
  if (typeof val === "string") return val.trim();
  return val;
}

const positiveQtySchema = z.preprocess(
  preprocessDecimal,
  z
    .string()
    .regex(DECIMAL_3_PATTERN, "Quantity must be a positive decimal with up to 3 decimal places")
    .refine((v) => parseScaled3(v) > 0n, "Quantity must be strictly greater than 0")
    .transform((v) => normalizeDecimal3(v))
);

const nonNegativeCostSchema = z.preprocess(
  preprocessDecimal,
  z
    .string()
    .regex(DECIMAL_3_PATTERN, "Unit cost must be a non-negative decimal with up to 3 decimal places")
    .refine((v) => parseScaled3(v) >= 0n, "Unit cost cannot be negative")
    .transform((v) => normalizeDecimal3(v))
);

const booleanQuerySchema = z.preprocess((val) => {
  if (val === "true" || val === true) return true;
  if (val === "false" || val === false) return false;
  return undefined;
}, z.boolean().optional());

export const listStockLevelsQuerySchema = z.object({
  depot_id: z.string().uuid().optional(),
  article_id: z.string().uuid().optional(),
  search: z.string().trim().min(1).max(120).optional(),
  alert_only: booleanQuerySchema,
  non_zero_only: booleanQuerySchema,
  exercice: z.coerce.number().int().min(2000).max(2100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25)
});

export const listStockMovementsQuerySchema = z.object({
  depot_id: z.string().uuid().optional(),
  article_id: z.string().uuid().optional(),
  type_mouvement: stockMovementTypeSchema.optional(),
  sens: stockMovementDirectionSchema.optional(),
  source_doc_type: stockSourceDocTypeSchema.optional(),
  date_from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date")
    .optional(),
  date_to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25)
});

/**
 * Accepts any valid StockMovementType at the schema level so that automatic types
 * are explicitly rejected by the domain guard with 400 ERR-STK-AUTO-MOVEMENT-FORBIDDEN.
 */
export const createManualStockMovementBodySchema = z.object({
  depot_id: z.string().uuid(),
  article_id: z.string().uuid(),
  type_mouvement: stockMovementTypeSchema,
  quantite: positiveQtySchema,
  cout_unitaire_tnd: nonNegativeCostSchema.optional(),
  motif: z.string().trim().max(500).nullable().optional(),
  beneficiaire_ref: z.string().trim().max(150).nullable().optional(),
  date_mouvement: z.string().datetime().nullable().optional()
});

export const reverseStockMovementParamsSchema = z.object({
  id: z.string().uuid()
});

export const reverseStockMovementBodySchema = z.object({
  motif: z.string().trim().min(5, "Motif must be at least 5 characters").max(500),
  date_mouvement: z.string().datetime().nullable().optional()
});

export const createStockClosingBodySchema = z.object({
  exercice: z.coerce.number().int().min(2000).max(2100),
  date_cloture: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date")
    .optional()
});

export const stockClosingExerciceParamsSchema = z.object({
  exercice: z.coerce.number().int().min(2000).max(2100)
});

export const listStockClosingLinesQuerySchema = z.object({
  depot_id: z.string().uuid().optional(),
  search: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25)
});

export type ManualStockMovementType = (typeof MANUAL_STOCK_MOVEMENT_TYPES)[number];
export type ListStockLevelsQuery = z.infer<typeof listStockLevelsQuerySchema>;
export type ListStockMovementsQuery = z.infer<typeof listStockMovementsQuerySchema>;
export type CreateManualStockMovementBody = z.infer<typeof createManualStockMovementBodySchema>;
export type ReverseStockMovementParams = z.infer<typeof reverseStockMovementParamsSchema>;
export type ReverseStockMovementBody = z.infer<typeof reverseStockMovementBodySchema>;
export type CreateStockClosingBody = z.infer<typeof createStockClosingBodySchema>;
export type StockClosingExerciceParams = z.infer<typeof stockClosingExerciceParamsSchema>;
export type ListStockClosingLinesQuery = z.infer<typeof listStockClosingLinesQuerySchema>;
