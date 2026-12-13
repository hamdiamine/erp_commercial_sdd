import { z } from "zod";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const createFiscalYearRequestSchema = z
  .object({
    label: z.string().min(2).max(32),
    start_date: z.string().regex(isoDateRegex, "Expected YYYY-MM-DD"),
    end_date: z.string().regex(isoDateRegex, "Expected YYYY-MM-DD"),
    is_default: z.boolean().optional().default(false)
  })
  .refine((data) => data.end_date > data.start_date, {
    message: "end_date must be strictly after start_date",
    path: ["end_date"]
  });

export type CreateFiscalYearRequestBody = z.infer<typeof createFiscalYearRequestSchema>;
