import { z } from "zod";
import { quoteLineInputSchema } from "../quotes/quotes.schema.js";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_3_REGEX = /^\d+(\.\d{1,3})?$/;

export const invoiceStatusEnumSchema = z.enum([
  "EN_COURS",
  "EN_VALIDATION",
  "VALIDEE",
  "ANNULEE",
  "ANNULEE_PAR_AVOIR"
]);

export const paymentSettlementStatusEnumSchema = z.enum([
  "NON_REGLEE",
  "REGLEE_PARTIELLEMENT",
  "REGLEE_TOTALEMENT",
  "ANNULEE_PAR_AVOIR"
]);

export const invoiceIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const fromOrderParamsSchema = z.object({
  orderId: z.string().uuid()
});

export const fromQuoteParamsSchema = z.object({
  quoteId: z.string().uuid()
});

const booleanQuerySchema = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((v) => v === true || v === "true" || v === "1")
  .optional();

export const listInvoicesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  search: z.string().trim().max(120).optional(),
  statutFacture: invoiceStatusEnumSchema.optional(),
  statut_facture: invoiceStatusEnumSchema.optional(),
  statutReglement: paymentSettlementStatusEnumSchema.optional(),
  statut_reglement: paymentSettlementStatusEnumSchema.optional(),
  clientId: z.string().uuid().optional(),
  client_id: z.string().uuid().optional(),
  secteurZoneId: z.string().uuid().optional(),
  secteur_zone_id: z.string().uuid().optional(),
  dateFrom: z.string().regex(ISO_DATE_REGEX).optional(),
  date_from: z.string().regex(ISO_DATE_REGEX).optional(),
  dateTo: z.string().regex(ISO_DATE_REGEX).optional(),
  date_to: z.string().regex(ISO_DATE_REGEX).optional(),
  echuesUniquement: booleanQuerySchema,
  echues_uniquement: booleanQuerySchema,
  openOnly: booleanQuerySchema,
  ouvertesUniquement: booleanQuerySchema,
  ouvertes_uniquement: booleanQuerySchema
});

export const invoiceLineInputSchema = quoteLineInputSchema.extend({
  devis_ligne_id: z.string().uuid().nullable().optional(),
  commande_ligne_id: z.string().uuid().nullable().optional(),
  bl_ligne_id: z.string().uuid().nullable().optional(),
  include_linked_elements: z.boolean().optional()
});

export const createInvoiceBodySchema = z
  .object({
    client_id: z.string().uuid(),
    depot_id: z.string().uuid().nullable().optional(),
    depotId: z.string().uuid().nullable().optional(),
    date_facture: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD"),
    modalite_paiement_id: z.string().uuid(),
    formule_penalite_id: z.string().uuid().nullable().optional(),
    nb_jours_retard_penalite: z.coerce.number().int().min(0).max(3650).default(0),
    penalite_appliquee_tnd: z
      .string()
      .regex(DECIMAL_3_REGEX, "Format TND attendu (3 décimales max)")
      .optional(),
    penalite_motif_surcharge: z.string().trim().max(1000).nullable().optional(),
    valant_bl: z.boolean().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    lignes: z
      .array(invoiceLineInputSchema)
      .min(1, "Une facture doit contenir au moins une ligne")
  })
  .strict();

export const invoiceFromOrderLineSelectionSchema = z
  .object({
    commande_ligne_id: z.string().uuid(),
    quantite: z.string().regex(DECIMAL_3_REGEX, "Format quantité invalide"),
    designation_complementaire: z.string().trim().max(300).nullable().optional()
  })
  .strict();

export const invoiceFromOrderModeEnumSchema = z.enum(["DELIVERED_ONLY", "ORDER_REMAINING"]);

export const createInvoiceFromOrderBodySchema = z
  .object({
    mode: invoiceFromOrderModeEnumSchema.optional(),
    depot_id: z.string().uuid().nullable().optional(),
    depotId: z.string().uuid().nullable().optional(),
    date_facture: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD").optional(),
    modalite_paiement_id: z.string().uuid().optional(),
    formule_penalite_id: z.string().uuid().nullable().optional(),
    nb_jours_retard_penalite: z.coerce.number().int().min(0).max(3650).optional(),
    penalite_appliquee_tnd: z
      .string()
      .regex(DECIMAL_3_REGEX, "Format TND attendu (3 décimales max)")
      .optional(),
    penalite_motif_surcharge: z.string().trim().max(1000).nullable().optional(),
    valant_bl: z.boolean().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    lignes: z.array(invoiceFromOrderLineSelectionSchema).min(1).optional()
  })
  .strict()
  .optional();

export const invoiceFromQuoteLineSelectionSchema = z
  .object({
    devis_ligne_id: z.string().uuid().optional(),
    devisLigneId: z.string().uuid().optional(),
    quantite: z.union([
      z.string().regex(DECIMAL_3_REGEX, "Format quantité invalide"),
      z.number().positive("La quantité doit être positive")
    ]),
    designation_complementaire: z.string().trim().max(300).nullable().optional()
  })
  .strict()
  .refine((d) => Boolean(d.devis_ligne_id ?? d.devisLigneId), {
    message: "devis_ligne_id ou devisLigneId est obligatoire",
    path: ["devis_ligne_id"]
  });

export const createInvoiceFromQuoteBodySchema = z
  .object({
    depot_id: z.string().uuid().nullable().optional(),
    depotId: z.string().uuid().nullable().optional(),
    date_facture: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD").optional(),
    dateFacture: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD").optional(),
    modalite_paiement_id: z.string().uuid().optional(),
    modalitePaiementId: z.string().uuid().optional(),
    valant_bl: z.boolean().optional(),
    valantBl: z.boolean().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    lignes: z.array(invoiceFromQuoteLineSelectionSchema).min(1).optional(),
    lines: z.array(invoiceFromQuoteLineSelectionSchema).min(1).optional()
  })
  .strict()
  .optional();

export const invoiceFromDeliveryNoteLineSelectionSchema = z
  .object({
    bl_ligne_id: z.string().uuid(),
    quantite: z.string().regex(DECIMAL_3_REGEX, "Format quantité invalide"),
    designation_complementaire: z.string().trim().max(300).nullable().optional()
  })
  .strict();

export const createInvoiceFromDeliveryNotesBodySchema = z
  .object({
    deliveryNoteIds: z.array(z.string().uuid()).min(1, "Sélectionnez au moins un bon de livraison"),
    dateFacture: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD").optional(),
    date_facture: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD").optional(),
    modalitePaiementId: z.string().uuid().optional(),
    modalite_paiement_id: z.string().uuid().optional(),
    formule_penalite_id: z.string().uuid().nullable().optional(),
    valant_bl: z.boolean().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    lignes: z.array(invoiceFromDeliveryNoteLineSelectionSchema).min(1).optional()
  })
  .strict();

export const updateInvoiceBodySchema = z
  .object({
    depot_id: z.string().uuid().nullable().optional(),
    depotId: z.string().uuid().nullable().optional(),
    date_facture: z.string().regex(ISO_DATE_REGEX).optional(),
    modalite_paiement_id: z.string().uuid().optional(),
    formule_penalite_id: z.string().uuid().nullable().optional(),
    nb_jours_retard_penalite: z.coerce.number().int().min(0).max(3650).optional(),
    penalite_appliquee_tnd: z
      .string()
      .regex(DECIMAL_3_REGEX, "Format TND attendu (3 décimales max)")
      .nullable()
      .optional(),
    penalite_motif_surcharge: z.string().trim().max(1000).nullable().optional(),
    valant_bl: z.boolean().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    lignes: z.array(invoiceLineInputSchema).min(1).optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export const cancelValidationBodySchema = z
  .object({
    motif_annulation_validation: z
      .string()
      .trim()
      .min(10, "Le motif d'annulation de validation doit contenir au moins 10 caractères")
      .max(1000)
  })
  .strict();

export const invoicePdfQuerySchema = z.object({
  lang: z.enum(["fr", "ar"]).default("fr")
});

export type InvoiceIdParams = z.infer<typeof invoiceIdParamsSchema>;
export type FromOrderParams = z.infer<typeof fromOrderParamsSchema>;
export type FromQuoteParams = z.infer<typeof fromQuoteParamsSchema>;
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;
export type InvoiceLineInput = z.infer<typeof invoiceLineInputSchema>;
export type CreateInvoiceBody = z.infer<typeof createInvoiceBodySchema>;
export type CreateInvoiceFromOrderBody = z.infer<typeof createInvoiceFromOrderBodySchema>;
export type CreateInvoiceFromQuoteBody = z.infer<typeof createInvoiceFromQuoteBodySchema>;
export type CreateInvoiceFromDeliveryNotesBody = z.infer<
  typeof createInvoiceFromDeliveryNotesBodySchema
>;
export type UpdateInvoiceBody = z.infer<typeof updateInvoiceBodySchema>;
export type CancelValidationBody = z.infer<typeof cancelValidationBodySchema>;
export type InvoicePdfQuery = z.infer<typeof invoicePdfQuerySchema>;
