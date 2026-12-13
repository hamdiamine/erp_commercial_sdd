import { z } from "zod";

export const updateTenantRequestSchema = z.object({
  company_name: z.string().min(2).max(180).optional(),
  tax_id: z.string().min(5).max(32).optional(),
  rne_number: z.string().max(32).nullable().optional(),
  bank_rib: z
    .string()
    .regex(/^\d{20}$/, "RIB must be exactly 20 digits")
    .nullable()
    .optional(),
  address: z.string().nullable().optional(),
  logo_url: z.string().url().nullable().optional()
});

export type UpdateTenantRequestBody = z.infer<typeof updateTenantRequestSchema>;
