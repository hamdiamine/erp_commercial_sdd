import { z } from "zod";

export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);
export const warehouseTypeSchema = z.enum(["PRINCIPAL", "SAV", "DEMO", "TRANSIT", "AUTRE"]);

export const warehouseIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listWarehousesQuerySchema = z.object({
  statut: activeStatusSchema.optional(),
  type_depot: warehouseTypeSchema.optional(),
  search: z.string().trim().min(1).max(120).optional()
});

export const createWarehouseBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters"),
  libelle_fr: z.string().trim().min(2).max(150),
  libelle_ar: z.string().trim().max(150).nullable().optional(),
  adresse: z.string().trim().max(1000).nullable().optional(),
  type_depot: warehouseTypeSchema.default("PRINCIPAL"),
  est_defaut: z.boolean().default(false)
});

export const updateWarehouseBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters")
    .optional(),
  libelle_fr: z.string().trim().min(2).max(150).optional(),
  libelle_ar: z.string().trim().max(150).nullable().optional(),
  adresse: z.string().trim().max(1000).nullable().optional(),
  type_depot: warehouseTypeSchema.optional(),
  version_lock: z.number().int().min(1).optional()
});

export const updateWarehouseStatusBodySchema = z.object({
  statut: activeStatusSchema,
  version_lock: z.number().int().min(1).optional()
});

export type WarehouseIdParams = z.infer<typeof warehouseIdParamsSchema>;
export type ListWarehousesQuery = z.infer<typeof listWarehousesQuerySchema>;
export type CreateWarehouseBody = z.infer<typeof createWarehouseBodySchema>;
export type UpdateWarehouseBody = z.infer<typeof updateWarehouseBodySchema>;
export type UpdateWarehouseStatusBody = z.infer<typeof updateWarehouseStatusBodySchema>;
