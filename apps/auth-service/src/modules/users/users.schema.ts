import { z } from "zod";

export const userIdParamSchema = z.object({
  id: z.string().uuid()
});

export type UserIdParam = z.infer<typeof userIdParamSchema>;

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional()
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const createUserRequestSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(256),
  first_name: z.string().min(1).max(100),
  last_name: z.string().min(1).max(100),
  preferred_language: z.enum(["fr", "ar"]).optional().default("fr"),
  role_ids: z.array(z.string().uuid()).min(1)
});

export type CreateUserRequestBody = z.infer<typeof createUserRequestSchema>;

export const updateUserRequestSchema = z.object({
  first_name: z.string().min(1).max(100).optional(),
  last_name: z.string().min(1).max(100).optional(),
  preferred_language: z.enum(["fr", "ar"]).optional(),
  is_active: z.boolean().optional()
});

export type UpdateUserRequestBody = z.infer<typeof updateUserRequestSchema>;

export const updateUserRolesRequestSchema = z.object({
  role_ids: z.array(z.string().uuid()).min(1)
});

export type UpdateUserRolesRequestBody = z.infer<typeof updateUserRolesRequestSchema>;
