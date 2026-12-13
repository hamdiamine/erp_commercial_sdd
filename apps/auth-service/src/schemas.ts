import { z } from "zod";

export const uuidSchema = z.string().uuid();

export const loginRequestSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(256),
  tenant_tax_id: z.string().min(1).max(32).optional()
});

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

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional()
});

export const createUserRequestSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(256),
  first_name: z.string().min(1).max(100),
  last_name: z.string().min(1).max(100),
  preferred_language: z.enum(["fr", "ar"]).optional().default("fr"),
  role_ids: z.array(z.string().uuid()).min(1)
});

export const updateUserRequestSchema = z.object({
  first_name: z.string().min(1).max(100).optional(),
  last_name: z.string().min(1).max(100).optional(),
  preferred_language: z.enum(["fr", "ar"]).optional(),
  is_active: z.boolean().optional()
});

export const updateUserRolesRequestSchema = z.object({
  role_ids: z.array(z.string().uuid()).min(1)
});

export const createRoleRequestSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).nullable().optional(),
  permission_codes: z.array(z.string().min(1)).optional().default([])
});

export const updateRoleRequestSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(500).nullable().optional()
});

export const updateRolePermissionsRequestSchema = z.object({
  permission_codes: z.array(z.string().min(1))
});
