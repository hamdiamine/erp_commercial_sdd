import { z } from "zod";
import { quoteLineInputSchema } from "../quotes/quotes.schema.js";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const orderStatusEnumSchema = z.enum([
  "EN_COURS",
  "BLOQUEE_ENCOURS",
  "LIVREE_PARTIELLEMENT",
  "LIVREE",
  "SOLDEE",
  "EN_ANNULATION",
  "ANNULEE"
]);

export const orderOriginEnumSchema = z.enum(["DEVIS", "DIRECTE"]);

export const orderIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const fromQuoteParamsSchema = z.object({
  quoteId: z.string().uuid()
});

export const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  search: z.string().trim().max(120).optional(),
  statut: orderStatusEnumSchema.optional(),
  client_id: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  origine: orderOriginEnumSchema.optional(),
  date_from: z.string().regex(ISO_DATE_REGEX).optional(),
  dateFrom: z.string().regex(ISO_DATE_REGEX).optional(),
  date_to: z.string().regex(ISO_DATE_REGEX).optional(),
  dateTo: z.string().regex(ISO_DATE_REGEX).optional()
});

export const createOrderBodySchema = z
  .object({
    client_id: z.string().uuid(),
    date_commande: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD"),
    date_livraison_prevue: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD"),
    modalite_paiement_id: z.string().uuid(),
    responsable_suivi_id: z.string().uuid().optional(),
    formule_penalite_id: z.string().uuid().nullable().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    lignes: z.array(quoteLineInputSchema).min(1, "Une commande doit contenir au moins une ligne")
  })
  .strict();

export const convertQuoteToOrderBodySchema = z
  .object({
    date_commande: z.string().regex(ISO_DATE_REGEX).optional(),
    date_livraison_prevue: z.string().regex(ISO_DATE_REGEX).optional(),
    formule_penalite_id: z.string().uuid().nullable().optional(),
    responsable_suivi_id: z.string().uuid().optional()
  })
  .strict()
  .optional();

export const updateOrderBodySchema = z
  .object({
    date_livraison_prevue: z.string().regex(ISO_DATE_REGEX).optional(),
    modalite_paiement_id: z.string().uuid().optional(),
    formule_penalite_id: z.string().uuid().nullable().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    lignes: z.array(quoteLineInputSchema).min(1).optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export const unblockOrderBodySchema = z
  .object({
    motif_deblocage: z
      .string()
      .trim()
      .min(10, "Le motif de déblocage doit contenir au moins 10 caractères")
      .max(1000)
  })
  .strict();

export const closeOrCancelOrderBodySchema = z
  .object({
    motif_solde_annul_id: z.string().uuid("Le motif MOTIF_SOLDE_CMD est obligatoire"),
    commentaire: z.string().trim().max(1000).nullable().optional()
  })
  .strict();

export const validateCancelOrderBodySchema = z
  .object({
    decision: z.enum(["VALIDER", "REFUSER"]),
    commentaire: z.string().trim().max(1000).nullable().optional()
  })
  .strict();

export const orderPdfQuerySchema = z.object({
  lang: z.enum(["fr", "ar"]).default("fr")
});

export type OrderIdParams = z.infer<typeof orderIdParamsSchema>;
export type FromQuoteParams = z.infer<typeof fromQuoteParamsSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type CreateOrderBody = z.infer<typeof createOrderBodySchema>;
export type ConvertQuoteToOrderBody = z.infer<typeof convertQuoteToOrderBodySchema>;
export type UpdateOrderBody = z.infer<typeof updateOrderBodySchema>;
export type UnblockOrderBody = z.infer<typeof unblockOrderBodySchema>;
export type CloseOrCancelOrderBody = z.infer<typeof closeOrCancelOrderBodySchema>;
export type ValidateCancelOrderBody = z.infer<typeof validateCancelOrderBodySchema>;
export type OrderPdfQuery = z.infer<typeof orderPdfQuerySchema>;
