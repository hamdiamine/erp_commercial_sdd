import { z } from "zod";

const tndPositiveAmountSchema = z
  .string()
  .regex(/^\d+\.\d{3}$/, "Le montant doit être au format exact TND à 3 décimales (ex. 450.000)")
  .refine((val) => {
    const [i = "0", f = "000"] = val.split(".");
    return BigInt(i) * 1000n + BigInt(f) > 0n;
  }, "Le montant doit être strictement supérieur à 0.000");

const tndNonNegativeAmountSchema = z
  .string()
  .regex(/^\d+\.\d{3}$/, "Le montant doit être au format exact TND à 3 décimales (ex. 0.000)")
  .refine((val) => {
    const [i = "0", f = "000"] = val.split(".");
    return BigInt(i) * 1000n + BigInt(f) >= 0n;
  }, "Le montant doit être supérieur ou égal à 0.000");

const percentPositiveSchema = z
  .string()
  .regex(/^\d{1,3}\.\d{2}$/, "Le taux doit être au format pourcentage à 2 décimales (ex. 1.00)")
  .refine((val) => {
    const [i = "0", f = "00"] = val.split(".");
    const bps = BigInt(i) * 100n + BigInt(f);
    return bps > 0n && bps <= 10000n;
  }, "Le taux RS doit être compris entre 0.01 et 100.00");

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format de date attendu : YYYY-MM-DD");

export const paymentMethodSchema = z.enum(["ESPECES", "VIREMENT", "CHEQUE", "EFFET_TRAITE"]);
export const paymentStatusSchema = z.enum([
  "BROUILLON",
  "EN_PORTEFEUILLE",
  "REMIS_EN_BANQUE",
  "ENCAISSE",
  "IMPAYE",
  "REGULARISE",
  "ANNULE"
]);
export const withholdingTaxBaseSchema = z.enum(["TTC", "HT"]);
export const withholdingCertStatusSchema = z.enum(["EN_ATTENTE", "RECU", "ANNULE"]);
export const unpaidHandlingPolicySchema = z.enum(["SUIVI_PIECE", "REOUVERTURE_FACTURE"]);

export const paymentIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const customerIdParamsSchema = z.object({
  customerId: z.string().uuid()
});

export const paymentAllocationIdParamsSchema = z.object({
  id: z.string().uuid(),
  allocationId: z.string().uuid()
});

export const listPaymentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  q: z.string().trim().max(120).optional(),
  client_id: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  compte_tresorerie_id: z.string().uuid().optional(),
  mode_reglement: paymentMethodSchema.optional(),
  statut: paymentStatusSchema.optional(),
  has_unallocated_balance: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  has_withholding_tax: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  withholding_cert_status: withholdingCertStatusSchema.optional(),
  date_debut: isoDateSchema.optional(),
  date_fin: isoDateSchema.optional()
});

export const paymentAllocationInputSchema = z.object({
  facture_id: z.string().uuid(),
  echeance_id: z.string().uuid().nullable().optional(),
  montant_impute_tnd: tndPositiveAmountSchema
});

export const paymentRegularizationInputSchema = z.object({
  reglement_impaye_id: z.string().uuid(),
  montant_impute_tnd: tndPositiveAmountSchema
});

export const withholdingTaxInputSchema = z.object({
  taux_rs_pct: percentPositiveSchema,
  assiette_type: withholdingTaxBaseSchema.default("TTC"),
  montant_assiette_tnd: tndPositiveAmountSchema,
  montant_rs_tnd: tndPositiveAmountSchema.optional(),
  numero_certificat_rs: z.string().trim().min(1).max(80).nullable().optional(),
  date_certificat_rs: isoDateSchema.nullable().optional()
});

export const createPaymentBodySchema = z.object({
  client_id: z.string().uuid(),
  date_reglement: isoDateSchema,
  mode_reglement: paymentMethodSchema,
  compte_tresorerie_id: z.string().uuid().nullable().optional(),
  montant_encaisse_tnd: tndPositiveAmountSchema,
  reference_piece: z.string().trim().max(80).nullable().optional(),
  banque_emettrice: z.string().trim().max(120).nullable().optional(),
  tireur: z.string().trim().max(150).nullable().optional(),
  date_echeance_piece: isoDateSchema.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  withholding_tax: withholdingTaxInputSchema.nullable().optional(),
  allocations: z.array(paymentAllocationInputSchema).default([]),
  regularizations: z.array(paymentRegularizationInputSchema).default([])
});

export const allocatePaymentBodySchema = z.object({
  allocations: z.array(paymentAllocationInputSchema).min(1)
});

export const regularizePaymentBodySchema = z.object({
  regularizations: z.array(paymentRegularizationInputSchema).min(1)
});

export const clearPaymentBodySchema = z.object({
  date_encaissement: isoDateSchema,
  frais_bancaires_tnd: tndNonNegativeAmountSchema.default("0.000")
});

export const bouncePaymentBodySchema = z
  .object({
    motif_rejet_id: z.string().uuid().nullable().optional(),
    motif_rejet: z.string().trim().min(5).max(500).optional(),
    date_rejet: isoDateSchema,
    frais_rejet_tnd: tndNonNegativeAmountSchema.default("0.000"),
    debiter_frais_bancaires: z.boolean().default(true)
  })
  .refine((v) => Boolean(v.motif_rejet_id || (v.motif_rejet && v.motif_rejet.length >= 5)), {
    message: "Le motif de rejet (ou un motif référentiel) est obligatoire",
    path: ["motif_rejet"]
  });

export const cancelWithholdingTaxBodySchema = z.object({
  motif: z
    .string()
    .trim()
    .min(10, "Le motif d'annulation de la RS doit contenir au moins 10 caractères")
    .max(500)
});

export const deallocatePaymentBodySchema = z.object({
  motif: z.string().trim().min(10, "Le motif de délettrage doit contenir au moins 10 caractères").max(500)
});

export const updateWithholdingCertificateBodySchema = z.object({
  numero_certificat_rs: z.string().trim().min(1).max(80),
  date_certificat_rs: isoDateSchema
});

export const cancelPaymentBodySchema = z.object({
  motif: z.string().trim().min(10, "Le motif d'annulation doit contenir au moins 10 caractères").max(500)
});

export const receiptPdfQuerySchema = z.object({
  lang: z.enum(["fr", "ar"]).default("fr")
});

export type PaymentIdParams = z.infer<typeof paymentIdParamsSchema>;
export type CustomerIdParams = z.infer<typeof customerIdParamsSchema>;
export type PaymentAllocationIdParams = z.infer<typeof paymentAllocationIdParamsSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
export type PaymentAllocationInput = z.infer<typeof paymentAllocationInputSchema>;
export type PaymentRegularizationInput = z.infer<typeof paymentRegularizationInputSchema>;
export type WithholdingTaxInput = z.infer<typeof withholdingTaxInputSchema>;
export type CreatePaymentBody = z.infer<typeof createPaymentBodySchema>;
export type AllocatePaymentBody = z.infer<typeof allocatePaymentBodySchema>;
export type RegularizePaymentBody = z.infer<typeof regularizePaymentBodySchema>;
export type ClearPaymentBody = z.infer<typeof clearPaymentBodySchema>;
export type BouncePaymentBody = z.infer<typeof bouncePaymentBodySchema>;
export type CancelWithholdingTaxBody = z.infer<typeof cancelWithholdingTaxBodySchema>;
export type DeallocatePaymentBody = z.infer<typeof deallocatePaymentBodySchema>;
export type UpdateWithholdingCertificateBody = z.infer<typeof updateWithholdingCertificateBodySchema>;
export type CancelPaymentBody = z.infer<typeof cancelPaymentBodySchema>;
export type ReceiptPdfQuery = z.infer<typeof receiptPdfQuerySchema>;
