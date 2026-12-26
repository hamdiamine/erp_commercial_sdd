import { z } from "zod";
import { quoteLineInputSchema } from "../quotes/quotes.schema.js";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_3_REGEX = /^\d+(\.\d{1,3})?$/;

export const deliveryNoteTypeEnumSchema = z.enum(["BON_LIVRAISON", "PV_RECEPTION"]);

export const deliveryNoteStatusEnumSchema = z.enum([
  "BROUILLON",
  "VALIDE",
  "FACTURE_PARTIELLEMENT",
  "FACTURE",
  "ANNULE"
]);

export const deliveryNoteIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const deliveryNoteFromOrderParamsSchema = z.object({
  orderId: z.string().uuid()
});

export const listDeliverableLinesQuerySchema = z
  .object({
    clientId: z.string().uuid().optional(),
    client_id: z.string().uuid().optional()
  })
  .refine((v) => Boolean(v.clientId ?? v.client_id), {
    message: "Le paramètre clientId est obligatoire",
    path: ["clientId"]
  });

const booleanQuerySchema = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((v) => v === true || v === "true" || v === "1")
  .optional();

export const listDeliveryNotesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  search: z.string().trim().max(120).optional(),
  statut: deliveryNoteStatusEnumSchema.optional(),
  typeDocument: deliveryNoteTypeEnumSchema.optional(),
  type_document: deliveryNoteTypeEnumSchema.optional(),
  clientId: z.string().uuid().optional(),
  client_id: z.string().uuid().optional(),
  commandeId: z.string().uuid().optional(),
  commande_id: z.string().uuid().optional(),
  dateFrom: z.string().regex(ISO_DATE_REGEX).optional(),
  date_from: z.string().regex(ISO_DATE_REGEX).optional(),
  dateTo: z.string().regex(ISO_DATE_REGEX).optional(),
  date_to: z.string().regex(ISO_DATE_REGEX).optional(),
  nonFacturesUniquement: booleanQuerySchema,
  non_factures_uniquement: booleanQuerySchema
});

export const deliveryNoteLineInputSchema = quoteLineInputSchema
  .omit({ quantite: true, article_id: true })
  .extend({
    article_id: z.string().uuid().optional(),
    quantite: z.string().regex(DECIMAL_3_REGEX, "Format quantité invalide").optional(),
    qte_livree: z.string().regex(DECIMAL_3_REGEX, "Format quantité livrée invalide").optional(),
    commande_ligne_id: z.string().uuid().nullable().optional(),
    numero_serie_lot: z.string().trim().max(100).nullable().optional()
  })
  .refine((v) => Boolean(v.qte_livree ?? v.quantite), {
    message: "La quantité livrée est obligatoire",
    path: ["qte_livree"]
  })
  .refine((v) => Boolean(v.article_id ?? v.commande_ligne_id), {
    message: "L'article ou la ligne de commande est obligatoire",
    path: ["article_id"]
  });

export const createDeliveryNoteBodySchema = z
  .object({
    type_document: deliveryNoteTypeEnumSchema.default("BON_LIVRAISON"),
    client_id: z.string().uuid(),
    depot_id: z.string().uuid().nullable().optional(),
    depotId: z.string().uuid().nullable().optional(),
    secteur_zone_id: z.string().uuid().optional(),
    date_livraison: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD"),
    adresse_livraison: z.string().trim().max(1000).nullable().optional(),
    transporteur: z.string().trim().max(150).nullable().optional(),
    immatriculation_vehicule: z.string().trim().max(40).nullable().optional(),
    nom_chauffeur: z.string().trim().max(120).nullable().optional(),
    observations: z.string().trim().max(4000).nullable().optional(),
    imprimer_valorise: z.boolean().optional(),
    lignes: z
      .array(deliveryNoteLineInputSchema)
      .min(1, "Un bon de livraison doit contenir au moins une ligne")
  })
  .strict();

export const deliveryNoteFromOrderLineSelectionSchema = z
  .object({
    commande_ligne_id: z.string().uuid(),
    qte_livree: z.string().regex(DECIMAL_3_REGEX, "Format quantité livrée invalide"),
    numero_serie_lot: z.string().trim().max(100).nullable().optional(),
    designation_complementaire: z.string().trim().max(300).nullable().optional()
  })
  .strict();

export const createDeliveryNoteFromOrderBodySchema = z
  .object({
    type_document: deliveryNoteTypeEnumSchema.default("BON_LIVRAISON"),
    depot_id: z.string().uuid().nullable().optional(),
    depotId: z.string().uuid().nullable().optional(),
    date_livraison: z.string().regex(ISO_DATE_REGEX, "Format date attendu : YYYY-MM-DD").optional(),
    adresse_livraison: z.string().trim().max(1000).nullable().optional(),
    transporteur: z.string().trim().max(150).nullable().optional(),
    immatriculation_vehicule: z.string().trim().max(40).nullable().optional(),
    nom_chauffeur: z.string().trim().max(120).nullable().optional(),
    observations: z.string().trim().max(4000).nullable().optional(),
    imprimer_valorise: z.boolean().optional(),
    lignes: z.array(deliveryNoteFromOrderLineSelectionSchema).min(1).optional()
  })
  .strict()
  .optional();

export const updateDeliveryNoteBodySchema = z
  .object({
    type_document: deliveryNoteTypeEnumSchema.optional(),
    depot_id: z.string().uuid().nullable().optional(),
    depotId: z.string().uuid().nullable().optional(),
    date_livraison: z.string().regex(ISO_DATE_REGEX).optional(),
    adresse_livraison: z.string().trim().max(1000).nullable().optional(),
    transporteur: z.string().trim().max(150).nullable().optional(),
    immatriculation_vehicule: z.string().trim().max(40).nullable().optional(),
    nom_chauffeur: z.string().trim().max(120).nullable().optional(),
    observations: z.string().trim().max(4000).nullable().optional(),
    imprimer_valorise: z.boolean().optional(),
    lignes: z.array(deliveryNoteLineInputSchema).min(1).optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export const cancelDeliveryNoteBodySchema = z
  .object({
    motif_annulation: z
      .string()
      .trim()
      .min(10, "Le motif d'annulation doit contenir au moins 10 caractères")
      .max(1000)
  })
  .strict();

export const deliveryNotePdfQuerySchema = z.object({
  lang: z.enum(["fr", "ar"]).default("fr"),
  valued: booleanQuerySchema
});

export type DeliveryNoteIdParams = z.infer<typeof deliveryNoteIdParamsSchema>;
export type DeliveryNoteFromOrderParams = z.infer<typeof deliveryNoteFromOrderParamsSchema>;
export type ListDeliverableLinesQuery = z.infer<typeof listDeliverableLinesQuerySchema>;
export type ListDeliveryNotesQuery = z.infer<typeof listDeliveryNotesQuerySchema>;
export type DeliveryNoteLineInput = z.infer<typeof deliveryNoteLineInputSchema>;
export type CreateDeliveryNoteBody = z.infer<typeof createDeliveryNoteBodySchema>;
export type CreateDeliveryNoteFromOrderBody = z.infer<typeof createDeliveryNoteFromOrderBodySchema>;
export type UpdateDeliveryNoteBody = z.infer<typeof updateDeliveryNoteBodySchema>;
export type CancelDeliveryNoteBody = z.infer<typeof cancelDeliveryNoteBodySchema>;
export type DeliveryNotePdfQuery = z.infer<typeof deliveryNotePdfQuerySchema>;
