import { z } from "zod";

export const vatStatusSchema = z.enum(["ACTIF", "INACTIF"]);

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

const vatRatePercentSchema = z.preprocess(
  toDecimalString,
  z
    .string()
    .refine(isRateInRange, "VAT rate must be between 0.00 and 100.00 with at most 2 decimals")
    .transform(normalizeRate)
);

export const vatIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listVatQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  statut: vatStatusSchema.optional()
});

export const createVatBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,20}$/, "Code must be 2-20 alphanumeric, '_' or '-' characters"),
  taux: vatRatePercentSchema,
  libelle: z.string().trim().min(2).max(120),
  libelle_ar: z.string().trim().max(120).nullable().optional()
});

export const updateVatBodySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,20}$/, "Code must be 2-20 alphanumeric, '_' or '-' characters")
    .optional(),
  taux: vatRatePercentSchema.optional(),
  libelle: z.string().trim().min(2).max(120).optional(),
  libelle_ar: z.string().trim().max(120).nullable().optional(),
  version_lock: z.number().int().min(1).optional()
});

export const updateVatStatusBodySchema = z.object({
  statut: vatStatusSchema,
  version_lock: z.number().int().min(1).optional()
});

export type VatIdParams = z.infer<typeof vatIdParamsSchema>;
export type ListVatQuery = z.infer<typeof listVatQuerySchema>;
export type CreateVatBody = z.infer<typeof createVatBodySchema>;
export type UpdateVatBody = z.infer<typeof updateVatBodySchema>;
export type UpdateVatStatusBody = z.infer<typeof updateVatStatusBodySchema>;
