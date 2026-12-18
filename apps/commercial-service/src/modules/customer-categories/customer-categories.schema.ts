import { z } from "zod";

export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);
export const riskLevelSchema = z.enum([
  "SOLVABLE",
  "MOYENNEMENT_SOLVABLE",
  "A_RISQUE",
  "PONCTUEL"
]);

const TND_NON_NEGATIVE_MILLIMES_REGEX = /^\d+\.\d{3}$/;
const DECIMAL_2_REGEX = /^\d{1,3}(\.\d{1,2})?$/;

function toDecimalString(val: unknown): unknown {
  if (typeof val === "number" && Number.isFinite(val)) {
    return String(val);
  }
  if (typeof val === "string") {
    return val.trim();
  }
  return val;
}

function normalizePercent(raw: string): string {
  const [intPart = "0", fracPart = ""] = raw.trim().split(".");
  const normalizedInt = intPart.replace(/^0+(?=\d)/, "") || "0";
  return `${normalizedInt}.${fracPart.padEnd(2, "0")}`;
}

function isPercentInRange(raw: string): boolean {
  if (!DECIMAL_2_REGEX.test(raw)) return false;
  const [intPart = "0", fracPart = ""] = raw.split(".");
  const scaled = BigInt(intPart) * 100n + BigInt(fracPart.padEnd(2, "0"));
  return scaled >= 0n && scaled <= 10_000n;
}

const optionalNullablePercentSchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null || val === "") return val === "" ? null : val;
    return toDecimalString(val);
  },
  z
    .string()
    .refine(isPercentInRange, "Discount max % must be between 0.00 and 100.00 with at most 2 decimals")
    .transform(normalizePercent)
    .nullable()
    .optional()
);

export const nonNegativeMillimesSchema = z
  .string()
  .trim()
  .regex(
    TND_NON_NEGATIVE_MILLIMES_REGEX,
    "Expected non-negative TND amount with exactly 3 decimal places (millimes)"
  );

export const customerCategoryIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listCustomerCategoriesQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  niveau_risque: riskLevelSchema.optional(),
  statut: activeStatusSchema.optional()
});

export const createCustomerCategoryBodySchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{2,20}$/, "Code must be 2-20 alphanumeric, '_' or '-' characters"),
    libelle_fr: z.string().trim().min(2).max(100),
    libelle_ar: z.string().trim().max(100).nullable().optional(),
    niveau_risque: riskLevelSchema.optional().default("MOYENNEMENT_SOLVABLE"),
    encours_defaut_tnd: nonNegativeMillimesSchema.optional().default("0.000"),
    remise_max_pct: optionalNullablePercentSchema,
    delai_alerte_contentieux_j: z.number().int().min(1).optional().default(60),
    blocage_auto_impaye: z.boolean().optional().default(true),
    scenario_relance_id: z.string().uuid().nullable().optional()
  })
  .strict();

export const updateCustomerCategoryBodySchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{2,20}$/, "Code must be 2-20 alphanumeric, '_' or '-' characters")
      .optional(),
    libelle_fr: z.string().trim().min(2).max(100).optional(),
    libelle_ar: z.string().trim().max(100).nullable().optional(),
    niveau_risque: riskLevelSchema.optional(),
    encours_defaut_tnd: nonNegativeMillimesSchema.optional(),
    remise_max_pct: optionalNullablePercentSchema,
    delai_alerte_contentieux_j: z.number().int().min(1).optional(),
    blocage_auto_impaye: z.boolean().optional(),
    scenario_relance_id: z.string().uuid().nullable().optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export const updateCustomerCategoryStatusBodySchema = z
  .object({
    statut: activeStatusSchema,
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export type CustomerCategoryIdParams = z.infer<typeof customerCategoryIdParamsSchema>;
export type ListCustomerCategoriesQuery = z.infer<typeof listCustomerCategoriesQuerySchema>;
export type CreateCustomerCategoryBody = z.infer<typeof createCustomerCategoryBodySchema>;
export type UpdateCustomerCategoryBody = z.infer<typeof updateCustomerCategoryBodySchema>;
export type UpdateCustomerCategoryStatusBody = z.infer<
  typeof updateCustomerCategoryStatusBodySchema
>;
