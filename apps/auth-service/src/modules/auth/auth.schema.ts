import { z } from "zod";

export const loginRequestSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(256),
  tenant_tax_id: z.string().min(1).max(32).optional()
});

export type LoginRequestBody = z.infer<typeof loginRequestSchema>;

export const internalUserIdParamSchema = z.object({
  userId: z.string().uuid()
});

export type InternalUserIdParam = z.infer<typeof internalUserIdParamSchema>;
