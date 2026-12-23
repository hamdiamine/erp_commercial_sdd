import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TND_NON_NEGATIVE_MILLIMES_REGEX = /^\d+\.\d{3}$/;

function isValidCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const isoDateSchema = z
  .string()
  .regex(ISO_DATE_REGEX, "Expected calendar date in YYYY-MM-DD format")
  .refine(isValidCalendarDate, "Invalid calendar date");

export const nonNegativeMillimesSchema = z
  .string()
  .trim()
  .regex(
    TND_NON_NEGATIVE_MILLIMES_REGEX,
    "Expected non-negative TND amount with exactly 3 decimal places (millimes)"
  );

export const pricingIdParamsSchema = z.object({
  id: z.string().uuid()
});

const optionalTrimmedStringSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).optional()
);

const optionalUuidQuerySchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().uuid().optional()
);

export const availablePricingArticlesQuerySchema = z.object({
  q: optionalTrimmedStringSchema,
  categorieClientId: optionalUuidQuerySchema,
  entiteIndexationId: optionalUuidQuerySchema
});

export const listPricingQuerySchema = z.object({
  articleId: z.string().uuid().optional(),
  article_id: z.string().uuid().optional(),
  secteurZoneId: z.string().uuid().optional(),
  secteur_zone_id: z.string().uuid().optional(),
  categorieClientId: z.string().uuid().optional(),
  categorie_client_id: z.string().uuid().optional(),
  statut: z.enum(["ACTIF", "INACTIF"]).optional()
});

export const createPricingBodySchema = z
  .object({
    article_id: z.string().uuid(),
    secteur_zone_id: z.string().uuid().nullable().optional(),
    categorie_client_id: z.string().uuid().nullable().optional(),
    tva_id: z.string().uuid(),
    prix_unitaire_ht: nonNegativeMillimesSchema,
    date_debut: isoDateSchema
  })
  .strict();

export const openPricingPeriodBodySchema = z
  .object({
    tva_id: z.string().uuid(),
    prix_unitaire_ht: nonNegativeMillimesSchema,
    date_debut: isoDateSchema
  })
  .strict();

export const updatePricingStatusBodySchema = z
  .object({
    statut: z.enum(["ACTIF", "INACTIF"]),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export type PricingIdParams = z.infer<typeof pricingIdParamsSchema>;
export type AvailablePricingArticlesQuery = z.infer<typeof availablePricingArticlesQuerySchema>;
export type ListPricingQuery = z.infer<typeof listPricingQuerySchema>;
export type CreatePricingBody = z.infer<typeof createPricingBodySchema>;
export type OpenPricingPeriodBody = z.infer<typeof openPricingPeriodBodySchema>;
export type UpdatePricingStatusBody = z.infer<typeof updatePricingStatusBodySchema>;
