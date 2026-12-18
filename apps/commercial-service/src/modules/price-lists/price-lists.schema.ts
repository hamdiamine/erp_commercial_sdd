import { z } from "zod";

const CODE_REGEX = /^[A-Z0-9_-]{2,30}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_3_REGEX = /^\d+(?:\.\d{1,3})?$/;
const DECIMAL_2_REGEX = /^\d+(?:\.\d{1,2})?$/;

const decimal3Schema = z.union([z.string(), z.number()]).transform((val, ctx) => {
  const str = (typeof val === "number" ? String(val) : val).trim();
  if (!DECIMAL_3_REGEX.test(str)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Valeur décimale invalide (max 3 décimales)"
    });
    return z.NEVER;
  }
  const [intPart = "0", fracPart = ""] = str.split(".");
  return `${intPart}.${fracPart.padEnd(3, "0")}`;
});

const decimal2Schema = z.union([z.string(), z.number()]).transform((val, ctx) => {
  const str = (typeof val === "number" ? String(val) : val).trim();
  if (!DECIMAL_2_REGEX.test(str)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Pourcentage invalide (max 2 décimales)"
    });
    return z.NEVER;
  }
  const [intPart = "0", fracPart = ""] = str.split(".");
  return `${intPart}.${fracPart.padEnd(2, "0")}`;
});

export const priceListScopeSchema = z.enum(["GLOBAL", "CATEGORIE_CLIENT", "CLIENT", "CONTRAT"]);
export const priceListStatusSchema = z.enum(["BROUILLON", "ACTIVE", "ARCHIVEE"]);

export const priceListIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listPriceListsQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  portee: priceListScopeSchema.optional(),
  clientId: z.string().uuid().optional(),
  client_id: z.string().uuid().optional(),
  categorieClientId: z.string().uuid().optional(),
  categorie_client_id: z.string().uuid().optional(),
  statut: priceListStatusSchema.optional(),
  validOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  valid_on: z.string().regex(ISO_DATE_REGEX, "Format date attendu YYYY-MM-DD").optional()
});

export const priceListLineInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    article_id: z.string().uuid(),
    qte_min: decimal3Schema,
    qte_max: decimal3Schema,
    prix_unitaire_ht: decimal3Schema,
    taux_remise_pct: decimal2Schema.optional().default("0.00")
  })
  .strict();

export const createPriceListBodySchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => CODE_REGEX.test(v), {
        message: "Code invalide (2-30 caractères alphanumériques, _ ou -)"
      }),
    intitule: z.string().trim().min(2).max(150),
    portee: priceListScopeSchema,
    client_id: z.string().uuid().nullable().optional(),
    categorie_client_id: z.string().uuid().nullable().optional(),
    devise: z.literal("TND").optional().default("TND"),
    date_debut: z.string().regex(ISO_DATE_REGEX, "Format date attendu YYYY-MM-DD"),
    date_fin: z.string().regex(ISO_DATE_REGEX, "Format date attendu YYYY-MM-DD"),
    statut: priceListStatusSchema.optional().default("BROUILLON"),
    lignes: z.array(priceListLineInputSchema).default([])
  })
  .strict();

export const updatePriceListBodySchema = z
  .object({
    intitule: z.string().trim().min(2).max(150).optional(),
    portee: priceListScopeSchema.optional(),
    client_id: z.string().uuid().nullable().optional(),
    categorie_client_id: z.string().uuid().nullable().optional(),
    devise: z.literal("TND").optional(),
    date_debut: z.string().regex(ISO_DATE_REGEX, "Format date attendu YYYY-MM-DD").optional(),
    date_fin: z.string().regex(ISO_DATE_REGEX, "Format date attendu YYYY-MM-DD").optional(),
    statut: priceListStatusSchema.optional(),
    lignes: z.array(priceListLineInputSchema).optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export const duplicatePriceListBodySchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => CODE_REGEX.test(v), {
        message: "Code invalide (2-30 caractères alphanumériques, _ ou -)"
      }),
    intitule: z.string().trim().min(2).max(150),
    date_debut: z.string().regex(ISO_DATE_REGEX, "Format date attendu YYYY-MM-DD"),
    date_fin: z.string().regex(ISO_DATE_REGEX, "Format date attendu YYYY-MM-DD"),
    revision_pct: z.coerce.number().min(-100).max(1000).optional().default(0)
  })
  .strict();

export const resolvePriceBodySchema = z
  .object({
    client_id: z.string().uuid(),
    article_id: z.string().uuid(),
    quantity: decimal3Schema,
    date: z.string().regex(ISO_DATE_REGEX, "Format date attendu YYYY-MM-DD")
  })
  .strict();

export type PriceListIdParams = z.infer<typeof priceListIdParamsSchema>;
export type ListPriceListsQuery = z.infer<typeof listPriceListsQuerySchema>;
export type PriceListLineInput = z.infer<typeof priceListLineInputSchema>;
export type CreatePriceListBody = z.infer<typeof createPriceListBodySchema>;
export type UpdatePriceListBody = z.infer<typeof updatePriceListBodySchema>;
export type DuplicatePriceListBody = z.infer<typeof duplicatePriceListBodySchema>;
export type ResolvePriceBody = z.infer<typeof resolvePriceBodySchema>;
