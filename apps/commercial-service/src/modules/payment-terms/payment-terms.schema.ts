import { z } from "zod";

export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);
export const paymentMethodSchema = z.enum(["ESPECES", "CHEQUE", "EFFET_TRAITE", "VIREMENT"]);
export const dueDateBaseSchema = z.enum(["DATE_FACTURATION", "DATE_CONVENTION", "DATE_LIVRAISON"]);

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

function normalizeRate(raw: string): string {
  const [intPart = "0", fracPart = ""] = raw.trim().split(".");
  const normalizedInt = intPart.replace(/^0+(?=\d)/, "") || "0";
  return `${normalizedInt}.${fracPart.padEnd(2, "0")}`;
}

function isRateInRange(raw: string): boolean {
  if (!DECIMAL_2_REGEX.test(raw)) return false;
  const [intPart = "0", fracPart = ""] = raw.split(".");
  const scaled = BigInt(intPart) * 100n + BigInt(fracPart.padEnd(2, "0"));
  return scaled >= 0n && scaled <= 10_000n;
}

const rsRatePercentSchema = z.preprocess(
  toDecimalString,
  z
    .string()
    .refine(isRateInRange, "RS rate must be between 0.00 and 100.00 with at most 2 decimals")
    .transform(normalizeRate)
);

export const paymentTrancheSchema = z.object({
  pct: z
    .number()
    .finite()
    .gt(0, "Tranche percentage must be strictly positive")
    .max(100, "Tranche percentage cannot exceed 100")
    .refine((v) => {
      const scaled = v * 100;
      return Math.abs(scaled - Math.round(scaled)) < 1e-6;
    }, "Tranche percentage supports at most 2 decimal places"),
  jours: z.number().int().min(0, "Tranche days must be >= 0")
});

export const paymentTermIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listPaymentTermsQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  mode_reglement: paymentMethodSchema.optional(),
  base_calcul_echeance: dueDateBaseSchema.optional(),
  statut: activeStatusSchema.optional()
});

export const createPaymentTermBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters"),
  libelle_fr: z.string().trim().min(2).max(150),
  libelle_ar: z.string().trim().max(150).nullable().optional(),
  mode_reglement: paymentMethodSchema,
  base_calcul_echeance: dueDateBaseSchema,
  nb_jours: z.number().int().min(0),
  fin_de_mois: z.boolean().optional().default(false),
  nb_echeances: z.number().int().min(1),
  tranches_json: z.array(paymentTrancheSchema).min(1),
  taux_rs_defaut: rsRatePercentSchema.optional().default("0.00")
});

export const updatePaymentTermBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/, "Code must be 2-30 alphanumeric, '_' or '-' characters")
    .optional(),
  libelle_fr: z.string().trim().min(2).max(150).optional(),
  libelle_ar: z.string().trim().max(150).nullable().optional(),
  mode_reglement: paymentMethodSchema.optional(),
  base_calcul_echeance: dueDateBaseSchema.optional(),
  nb_jours: z.number().int().min(0).optional(),
  fin_de_mois: z.boolean().optional(),
  nb_echeances: z.number().int().min(1).optional(),
  tranches_json: z.array(paymentTrancheSchema).min(1).optional(),
  taux_rs_defaut: rsRatePercentSchema.optional(),
  version_lock: z.number().int().min(1).optional()
});

export const updatePaymentTermStatusBodySchema = z.object({
  statut: activeStatusSchema,
  version_lock: z.number().int().min(1).optional()
});

export type PaymentTranche = z.infer<typeof paymentTrancheSchema>;
export type PaymentTermIdParams = z.infer<typeof paymentTermIdParamsSchema>;
export type ListPaymentTermsQuery = z.infer<typeof listPaymentTermsQuerySchema>;
export type CreatePaymentTermBody = z.infer<typeof createPaymentTermBodySchema>;
export type UpdatePaymentTermBody = z.infer<typeof updatePaymentTermBodySchema>;
export type UpdatePaymentTermStatusBody = z.infer<typeof updatePaymentTermStatusBodySchema>;
