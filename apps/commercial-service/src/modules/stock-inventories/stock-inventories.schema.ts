import { z } from "zod";
import { normalizeDecimal3, parseScaled3 } from "../../lib/stock-cump.js";

const DECIMAL_3_PATTERN = /^\d+(\.\d{1,3})?$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function preprocessDecimal(val: unknown): unknown {
  if (typeof val === "number" && Number.isFinite(val)) return String(val);
  if (typeof val === "string") return val.trim();
  return val;
}

const nonNegativeDecimal3Schema = z.preprocess(
  preprocessDecimal,
  z
    .string()
    .regex(DECIMAL_3_PATTERN, "Value must be a non-negative decimal with up to 3 decimal places")
    .refine((v) => parseScaled3(v) >= 0n, "Value cannot be negative")
    .transform((v) => normalizeDecimal3(v))
);

export const stockInventoryStatusSchema = z.enum(["BROUILLON", "EN_COURS", "VALIDE", "ANNULE"]);
export const stockInventoryScopeSchema = z.enum(["COMPLET", "PARTIEL"]);

export const listStockInventoriesQuerySchema = z.object({
  depot_id: z.string().uuid().optional(),
  statut: stockInventoryStatusSchema.optional(),
  date_from: z.string().regex(DATE_PATTERN, "Expected YYYY-MM-DD date").optional(),
  date_to: z.string().regex(DATE_PATTERN, "Expected YYYY-MM-DD date").optional(),
  search: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const stockInventoryIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const createStockInventoryBodySchema = z.object({
  depot_id: z.string().uuid(),
  date_inventaire: z.string().regex(DATE_PATTERN, "Expected YYYY-MM-DD date"),
  portee: stockInventoryScopeSchema.default("COMPLET"),
  article_ids: z.array(z.string().uuid()).optional(),
  notes: z.string().trim().max(2000).nullable().optional()
});

export const inventoryLineCountInputSchema = z.object({
  article_id: z.string().uuid(),
  qte_comptee: nonNegativeDecimal3Schema,
  cout_unitaire_tnd: nonNegativeDecimal3Schema.nullable().optional(),
  motif_ecart: z.string().trim().max(500).nullable().optional()
});

export const updateInventoryCountsBodySchema = z.object({
  lignes: z.array(inventoryLineCountInputSchema).min(1, "At least one counted line is required")
});

export const cancelStockInventoryBodySchema = z.object({
  motif: z.string().trim().min(3, "Cancellation reason must be at least 3 characters").max(500)
});

export type ListStockInventoriesQuery = z.infer<typeof listStockInventoriesQuerySchema>;
export type StockInventoryIdParams = z.infer<typeof stockInventoryIdParamsSchema>;
export type CreateStockInventoryBody = z.infer<typeof createStockInventoryBodySchema>;
export type UpdateInventoryCountsBody = z.infer<typeof updateInventoryCountsBodySchema>;
export type CancelStockInventoryBody = z.infer<typeof cancelStockInventoryBodySchema>;
