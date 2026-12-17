import { z } from "zod";

export const generalParameterValueTypeSchema = z.enum([
  "STRING",
  "INTEGER",
  "DECIMAL_MILLIMES",
  "PERCENT",
  "BOOLEAN"
]);

export type GeneralParameterValueType = z.infer<typeof generalParameterValueTypeSchema>;

export const listSystemParametersQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  type_valeur: generalParameterValueTypeSchema.optional()
});

export type ListSystemParametersQuery = z.infer<typeof listSystemParametersQuerySchema>;

export const systemParameterIdParamsSchema = z.object({
  id: z.string().uuid()
});

export type SystemParameterIdParams = z.infer<typeof systemParameterIdParamsSchema>;

export const updateSystemParameterBodySchema = z
  .object({
    valeur_numerique: z.string().trim().max(40).nullable().optional(),
    valeur_string: z.string().max(500).nullable().optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export type UpdateSystemParameterBody = z.infer<typeof updateSystemParameterBodySchema>;
