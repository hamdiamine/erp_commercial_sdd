import { z } from "zod";
import { normalizeDecimal3, parseScaled3 } from "../../lib/stock-cump.js";

const DECIMAL_3_PATTERN = /^\d+(\.\d{1,3})?$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

export const stockTransferStatusSchema = z.enum(["BROUILLON", "VALIDE", "ANNULE"]);

export const listStockTransfersQuerySchema = z.object({
  statut: stockTransferStatusSchema.optional(),
  depot_source_id: z.string().uuid().optional(),
  depot_destination_id: z.string().uuid().optional(),
  date_from: z.string().regex(DATE_PATTERN, "Expected YYYY-MM-DD date").optional(),
  date_to: z.string().regex(DATE_PATTERN, "Expected YYYY-MM-DD date").optional(),
  search: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const stockTransferIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const stockTransferLineInputSchema = z.object({
  article_id: z.string().uuid(),
  quantite: positiveQtySchema
});

export const createStockTransferBodySchema = z.object({
  depot_source_id: z.string().uuid(),
  depot_destination_id: z.string().uuid(),
  date_transfert: z.string().regex(DATE_PATTERN, "Expected YYYY-MM-DD date"),
  motif: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  lignes: z.array(stockTransferLineInputSchema).min(1, "At least one transfer line is required")
});

export const updateStockTransferBodySchema = createStockTransferBodySchema.extend({
  version_lock: z.number().int().min(1).optional()
});

export const cancelStockTransferBodySchema = z.object({
  motif: z.string().trim().min(3, "Cancellation reason must be at least 3 characters").max(500)
});

export type ListStockTransfersQuery = z.infer<typeof listStockTransfersQuerySchema>;
export type StockTransferIdParams = z.infer<typeof stockTransferIdParamsSchema>;
export type CreateStockTransferBody = z.infer<typeof createStockTransferBodySchema>;
export type UpdateStockTransferBody = z.infer<typeof updateStockTransferBodySchema>;
export type CancelStockTransferBody = z.infer<typeof cancelStockTransferBodySchema>;
