import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("audit-service")
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
