import { z } from "zod";

export const customerTypeSchema = z.enum(["MORALE", "PHYSIQUE", "ADMINISTRATION_PUBLIQUE"]);
export const customerStatusSchema = z.enum([
  "ACTIF",
  "INACTIF",
  "BLOQUE_RECOUVREMENT",
  "CONTENTIEUX"
]);
export const riskLevelSchema = z.enum([
  "SOLVABLE",
  "MOYENNEMENT_SOLVABLE",
  "A_RISQUE",
  "PONCTUEL"
]);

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

export const customerIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listCustomersQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  categorie_client_id: z.string().uuid().optional(),
  secteur_zone_id: z.string().uuid().optional(),
  niveau_risque: riskLevelSchema.optional(),
  statut: customerStatusSchema.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const createCustomerBodySchema = z
  .object({
    code_client: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{2,20}$/, "Customer code must be 2-20 alphanumeric, '_' or '-' characters")
      .optional(),
    raison_sociale: z.string().trim().min(2).max(200),
    type_client: customerTypeSchema.optional().default("MORALE"),
    matricule_fiscal: z.string().trim().min(1).max(30),
    registre_rne: z.string().trim().max(40).nullable().optional(),
    email_facturation: z.string().trim().email().max(150),
    telephone: z.string().trim().min(4).max(30),
    adresse: z.string().trim().min(2).max(1000),
    categorie_client_id: z.string().uuid(),
    niveau_risque: riskLevelSchema.optional(),
    secteur_zone_id: z.string().uuid(),
    commercial_user_id: z.string().uuid(),
    modalite_paiement_id: z.string().uuid().nullable().optional(),
    encours_autorise_tnd: nonNegativeMillimesSchema.optional(),
    exonere_tva: z.boolean().optional().default(false),
    fodec_exempt: z.boolean().optional().default(false),
    stamp_duty_exempt: z.boolean().optional().default(false),
    vat_suspension_cert_number: z.string().trim().max(80).nullable().optional(),
    vat_suspension_po_ref: z.string().trim().max(80).nullable().optional(),
    vat_suspension_valid_from: isoDateSchema.nullable().optional(),
    vat_suspension_valid_until: isoDateSchema.nullable().optional()
  })
  .strict();

export const updateCustomerBodySchema = z
  .object({
    raison_sociale: z.string().trim().min(2).max(200).optional(),
    type_client: customerTypeSchema.optional(),
    matricule_fiscal: z.string().trim().min(1).max(30).optional(),
    registre_rne: z.string().trim().max(40).nullable().optional(),
    email_facturation: z.string().trim().email().max(150).optional(),
    telephone: z.string().trim().min(4).max(30).optional(),
    adresse: z.string().trim().min(2).max(1000).optional(),
    categorie_client_id: z.string().uuid().optional(),
    niveau_risque: riskLevelSchema.optional(),
    secteur_zone_id: z.string().uuid().optional(),
    commercial_user_id: z.string().uuid().optional(),
    modalite_paiement_id: z.string().uuid().nullable().optional(),
    encours_autorise_tnd: nonNegativeMillimesSchema.optional(),
    exonere_tva: z.boolean().optional(),
    fodec_exempt: z.boolean().optional(),
    stamp_duty_exempt: z.boolean().optional(),
    vat_suspension_cert_number: z.string().trim().max(80).nullable().optional(),
    vat_suspension_po_ref: z.string().trim().max(80).nullable().optional(),
    vat_suspension_valid_from: isoDateSchema.nullable().optional(),
    vat_suspension_valid_until: isoDateSchema.nullable().optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export const updateCustomerStatusBodySchema = z
  .object({
    statut: customerStatusSchema,
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export type CustomerIdParams = z.infer<typeof customerIdParamsSchema>;
export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;
export type CreateCustomerBody = z.infer<typeof createCustomerBodySchema>;
export type UpdateCustomerBody = z.infer<typeof updateCustomerBodySchema>;
export type UpdateCustomerStatusBody = z.infer<typeof updateCustomerStatusBodySchema>;
