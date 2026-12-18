import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_QUANTITY_REGEX = /^\d+(\.\d{1,3})?$/;

export const resolveSalesPricingBodySchema = z
  .object({
    client_id: z.string().uuid(),
    article_id: z.string().uuid(),
    date_document: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD"),
    quantite: z
      .string()
      .regex(DECIMAL_QUANTITY_REGEX, "Quantité décimale positive attendue (max 3 décimales)")
  })
  .strict();

export type ResolveSalesPricingBody = z.infer<typeof resolveSalesPricingBodySchema>;
