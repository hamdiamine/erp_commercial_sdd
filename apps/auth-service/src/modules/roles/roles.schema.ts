import { z } from "zod";

export const roleIdParamSchema = z.object({
  id: z.string().uuid()
});

export type RoleIdParam = z.infer<typeof roleIdParamSchema>;

export const createRoleRequestSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).nullable().optional(),
  permission_codes: z.array(z.string().min(1)).optional().default([])
});

export type CreateRoleRequestBody = z.infer<typeof createRoleRequestSchema>;

export const updateRoleRequestSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(500).nullable().optional()
});

export type UpdateRoleRequestBody = z.infer<typeof updateRoleRequestSchema>;

export const updateRolePermissionsRequestSchema = z.object({
  permission_codes: z.array(z.string().min(1))
});

export type UpdateRolePermissionsRequestBody = z.infer<typeof updateRolePermissionsRequestSchema>;
