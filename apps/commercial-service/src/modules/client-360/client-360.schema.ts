import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [yStr, mStr, dStr] = value.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const isoDateSchema = z
  .string()
  .regex(ISO_DATE_REGEX, "Format de date attendu : YYYY-MM-DD")
  .refine(isValidCalendarDate, "Date calendaire invalide");

export const client360ParamsSchema = z.object({
  id: z.string().uuid()
});

export const client360DashboardQuerySchema = z.object({
  dateFrom: isoDateSchema.optional(),
  dateTo: isoDateSchema.optional(),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional()
});

export const client360StatementQuerySchema = z.object({
  dateFrom: isoDateSchema.optional(),
  dateTo: isoDateSchema.optional(),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(50)
});

export type Client360Params = z.infer<typeof client360ParamsSchema>;
export type Client360DashboardQuery = z.infer<typeof client360DashboardQuerySchema>;
export type Client360StatementQuery = z.infer<typeof client360StatementQuerySchema>;
