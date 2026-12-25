import { z } from "zod";
import { normalizeDecimal3, parseScaled3 } from "../../lib/stock-cump.js";

export const stockMovementTypeSchema = z.enum([
  "ENTREE_ACHAT",
  "SORTIE_VENTE",
  "RETOUR_CLIENT",
  "RETOUR_FOURNISSEUR",
  "TRANSFERT_SORTIE",
  "TRANSFERT_ENTREE",
  "INVENTAIRE_PLUS",
  "INVENTAIRE_MOINS",
  "AJUSTEMENT_MANUEL"
]);

export const stockMovementDirectionSchema = z.enum(["ENTREE", "SORTIE"]);

export const stockSourceDocTypeSchema = z.enum([
  "GOODS_RECEIPT",
  "SUPPLIER_INVOICE",
  "SUPPLIER_CREDIT_NOTE",
  "DELIVERY_NOTE",
  "INVOICE",
  "CREDIT_NOTE",
  "STOCK_TRANSFER",
  "STOCK_INVENTORY",
  "MANUAL_ADJUSTMENT"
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

export const createStockAdjustmentBodySchema = z.object({
  depot_id: z.string().uuid(),
  article_id: z.string().uuid(),
  sens: stockMovementDirectionSchema,
  quantite: positiveQtySchema,
  cout_unitaire_tnd: nonNegativeCostSchema.optional(),
  motif: z.string().trim().min(5, "Motif must be at least 5 characters").max(500),
  date_mouvement: z.string().datetime().optional()
});

export type ListStockLevelsQuery = z.infer<typeof listStockLevelsQuerySchema>;
export type ListStockMovementsQuery = z.infer<typeof listStockMovementsQuerySchema>;
export type CreateStockAdjustmentBody = z.infer<typeof createStockAdjustmentBodySchema>;
