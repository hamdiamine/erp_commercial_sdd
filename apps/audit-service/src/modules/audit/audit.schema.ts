import { z } from "zod";
import { authEventSchema, commercialEventSchema, kafkaEventSchema } from "@repo/events";

export const listAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  event_type: z.string().min(1).max(100).optional(),
  user_id: z.string().uuid().optional()
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;

export { authEventSchema, commercialEventSchema, kafkaEventSchema };
