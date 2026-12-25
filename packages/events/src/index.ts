import { z } from "zod";

export const KAFKA_TOPICS = {
  AUTH_EVENTS: "auth.events",
  AUTH_EVENTS_DLT: "auth.events.dlt",
  COMMERCIAL_EVENTS: "commercial.events",
  COMMERCIAL_EVENTS_DLT: "commercial.events.dlt"
} as const;

export type KafkaTopic = (typeof KAFKA_TOPICS)[keyof typeof KAFKA_TOPICS];

/**
 * Montant exact en Dinars Tunisiens avec 3 décimales (millimes).
 * Jamais de float binaire.
 */
export const tndAmountStringSchema = z
  .string()
  .regex(/^-?\d+\.\d{3}$/, "Expected exact TND decimal string with 3 decimal places (millimes)");

export type TndAmountString = z.infer<typeof tndAmountStringSchema>;

/**
 * Enveloppe standard obligatoire pour tout événement Kafka (@repo/events).
 */
export const baseEventEnvelopeSchema = z.object({
  event_id: z.string().uuid(),
  event_type: z.string().min(1),
  event_version: z.number().int().min(1),
  timestamp: z.string().datetime(),
  tenant_id: z.string().uuid().nullable(),
  user_id: z.string().uuid().nullable(),
  correlation_id: z.string().uuid()
});

export type BaseEventEnvelope = z.infer<typeof baseEventEnvelopeSchema>;

// ============================================================================
// Topic: auth.events
// ============================================================================

export const authUserLoggedInEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("auth.user.logged_in"),
  payload: z.object({
    ip_address: z.string().min(1),
    user_agent: z.string().min(1)
  })
});

export const authUserLoginFailedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("auth.user.login_failed"),
  payload: z.object({
    identifier: z.string().min(1),
    reason: z.enum(["INVALID_CREDENTIALS", "ACCOUNT_LOCKED", "TENANT_SUSPENDED"]),
    ip_address: z.string().min(1)
  })
});

export const authTenantCreatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("auth.tenant.created"),
  payload: z.object({
    company_name: z.string().min(1),
    tax_id: z.string().min(1)
  })
});

export const authPermissionsUpdatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("auth.permissions.updated"),
  payload: z.object({
    affected_user_ids: z.array(z.string().uuid()).min(1),
    role_id: z.string().uuid().nullable().optional(),
    reason: z.enum(["USER_ROLES_CHANGED", "ROLE_PERMISSIONS_CHANGED", "USER_DEACTIVATED"])
  })
});

export const authEventSchema = z.discriminatedUnion("event_type", [
  authUserLoggedInEventSchema,
  authUserLoginFailedEventSchema,
  authTenantCreatedEventSchema,
  authPermissionsUpdatedEventSchema
]);

export type AuthUserLoggedInEvent = z.infer<typeof authUserLoggedInEventSchema>;
export type AuthUserLoginFailedEvent = z.infer<typeof authUserLoginFailedEventSchema>;
export type AuthTenantCreatedEvent = z.infer<typeof authTenantCreatedEventSchema>;
export type AuthPermissionsUpdatedEvent = z.infer<typeof authPermissionsUpdatedEventSchema>;
export type AuthEvent = z.infer<typeof authEventSchema>;

// ============================================================================
// Topic: commercial.events
// ============================================================================

export const referentialEntityTypeSchema = z.enum([
  "GENERAL_PARAMETER",
  "VOCABULARY_TYPE",
  "VOCABULARY",
  "SECTOR_ZONE",
  "VAT_RATE",
  "ARTICLE_FAMILY",
  "ARTICLE_SUBFAMILY",
  "ARTICLE_SERVICE",
  "CHARACTERISTIC_PROFILE",
  "PRICING",
  "PRICING_PERIOD",
  "CUSTOMER_CATEGORY",
  "CUSTOMER",
  "PRICE_LIST",
  "PAYMENT_TERM",
  "REASON_ACTION",
  "PENALTY_FORMULA",
  "TREASURY_ACCOUNT",
  "SUPPLIER",
  "WAREHOUSE"
]);

export type ReferentialEntityType = z.infer<typeof referentialEntityTypeSchema>;

export const commercialReferentialCreatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.referential.created"),
  payload: z.object({
    entity_type: referentialEntityTypeSchema,
    entity_id: z.string().uuid(),
    code: z.string().min(1),
    summary: z.record(z.string(), z.unknown()).optional()
  })
});

export const commercialReferentialUpdatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.referential.updated"),
  payload: z.object({
    entity_type: referentialEntityTypeSchema,
    entity_id: z.string().uuid(),
    code: z.string().min(1),
    changed_fields: z.array(z.string().min(1)).min(1),
    version_lock: z.number().int().min(1).optional()
  })
});

export const commercialReferentialStatusChangedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.referential.status_changed"),
  payload: z.object({
    entity_type: referentialEntityTypeSchema,
    entity_id: z.string().uuid(),
    code: z.string().min(1),
    previous_status: z.string().min(1),
    new_status: z.string().min(1)
  })
});

export const commercialReferentialVocabularyChildrenLinkedEventSchema =
  baseEventEnvelopeSchema.extend({
    event_type: z.literal("commercial.referential.vocabulary_children_linked"),
    payload: z.object({
      parent_vocabulary_id: z.string().uuid(),
      parent_code: z.string().min(1),
      child_vocabulary_ids: z.array(z.string().uuid()).min(1)
    })
  });

export const commercialReferentialVocabularyChildUnlinkedEventSchema =
  baseEventEnvelopeSchema.extend({
    event_type: z.literal("commercial.referential.vocabulary_child_unlinked"),
    payload: z.object({
      parent_vocabulary_id: z.string().uuid(),
      parent_code: z.string().min(1),
      child_vocabulary_id: z.string().uuid(),
      child_code: z.string().min(1)
    })
  });

export const commercialReferentialPricingPeriodOpenedEventSchema =
  baseEventEnvelopeSchema.extend({
    event_type: z.literal("commercial.referential.pricing_period_opened"),
    payload: z.object({
      tarification_id: z.string().uuid(),
      article_id: z.string().uuid(),
      new_period_id: z.string().uuid(),
      previous_period_id: z.string().uuid().nullable().optional(),
      previous_period_closed_at: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional(),
      new_date_debut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      prix_unitaire_ht: tndAmountStringSchema,
      tva_id: z.string().uuid(),
      taux_tva: z.string().regex(/^\d{1,3}\.\d{2}$/)
    })
  });

export const commercialQuoteCreatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.quote.created"),
  payload: z.object({
    quote_id: z.string().uuid(),
    numero_devis: z.string().min(1),
    version_num: z.number().int().min(1),
    customer_id: z.string().uuid(),
    total_ttc: tndAmountStringSchema,
    alerte_encours: z.boolean()
  })
});

export const commercialQuoteSubmittedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.quote.submitted"),
  payload: z.object({
    quote_id: z.string().uuid(),
    numero_devis: z.string().min(1),
    version_num: z.number().int().min(1),
    customer_id: z.string().uuid(),
    total_ttc: tndAmountStringSchema
  })
});

export const commercialQuoteValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.quote.validated"),
  payload: z.object({
    quote_id: z.string().uuid(),
    numero_devis: z.string().min(1),
    version_num: z.number().int().min(1),
    customer_id: z.string().uuid(),
    total_ttc: tndAmountStringSchema,
    fiche_tarif_generee_id: z.string().uuid().nullable().optional(),
    validated_at: z.string().datetime()
  })
});

export const commercialQuoteRejectedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.quote.rejected"),
  payload: z.object({
    quote_id: z.string().uuid(),
    numero_devis: z.string().min(1),
    version_num: z.number().int().min(1),
    customer_id: z.string().uuid(),
    motif_rejet_id: z.string().uuid().nullable().optional(),
    commentaire: z.string().nullable().optional()
  })
});

export const commercialQuoteExpiredEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.quote.expired"),
  payload: z.object({
    quote_id: z.string().uuid(),
    numero_devis: z.string().min(1),
    date_expiration: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  })
});

export const commercialQuoteExpirationUnlockedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.quote.expiration_unlocked"),
  payload: z.object({
    quote_id: z.string().uuid(),
    numero_devis: z.string().min(1),
    date_expiration: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    motif_deblocage_expiration: z.string().min(10),
    unlocked_at: z.string().datetime()
  })
});

export const commercialQuoteConvertedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.quote.converted"),
  payload: z.object({
    quote_id: z.string().uuid(),
    numero_devis: z.string().min(1),
    order_id: z.string().uuid(),
    numero_commande: z.string().min(1),
    customer_id: z.string().uuid()
  })
});

export const commercialOrderCreatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.order.created"),
  payload: z.object({
    order_id: z.string().uuid(),
    numero_commande: z.string().min(1),
    source_quote_id: z.string().uuid().nullable().optional(),
    customer_id: z.string().uuid(),
    total_ttc: tndAmountStringSchema,
    statut: z.string().min(1),
    has_duplicate_articles: z.boolean()
  })
});

export const commercialOrderCreditBlockedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.order.credit_blocked"),
  payload: z.object({
    order_id: z.string().uuid(),
    numero_commande: z.string().min(1),
    customer_id: z.string().uuid(),
    encours_autorise_tnd: tndAmountStringSchema,
    encours_consomme_tnd: tndAmountStringSchema,
    depassement_tnd: tndAmountStringSchema
  })
});

export const commercialOrderCreditUnblockedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.order.credit_unblocked"),
  payload: z.object({
    order_id: z.string().uuid(),
    numero_commande: z.string().min(1),
    customer_id: z.string().uuid(),
    motif_deblocage: z.string().min(1),
    unblocked_at: z.string().datetime()
  })
});

export const commercialOrderClosedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.order.closed"),
  payload: z.object({
    order_id: z.string().uuid(),
    numero_commande: z.string().min(1),
    customer_id: z.string().uuid(),
    motif_solde_annul_id: z.string().uuid(),
    commentaire: z.string().nullable().optional()
  })
});

export const commercialOrderCancelledEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.order.cancelled"),
  payload: z.object({
    order_id: z.string().uuid(),
    numero_commande: z.string().min(1),
    customer_id: z.string().uuid(),
    motif_solde_annul_id: z.string().uuid(),
    requested_by: z.string().uuid(),
    approved_by: z.string().uuid()
  })
});

export const commercialDeliveryNoteCreatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.delivery_note.created"),
  payload: z.object({
    delivery_note_id: z.string().uuid(),
    numero_bl: z.string().min(1),
    type_document: z.enum(["BON_LIVRAISON", "PV_RECEPTION"]),
    source_order_id: z.string().uuid().nullable().optional(),
    customer_id: z.string().uuid(),
    montant_ttc: tndAmountStringSchema
  })
});

export const commercialDeliveryNoteValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.delivery_note.validated"),
  payload: z.object({
    delivery_note_id: z.string().uuid(),
    numero_bl: z.string().min(1),
    type_document: z.enum(["BON_LIVRAISON", "PV_RECEPTION"]),
    source_order_id: z.string().uuid().nullable().optional(),
    customer_id: z.string().uuid(),
    montant_ht: tndAmountStringSchema,
    montant_fodec: tndAmountStringSchema,
    montant_tva: tndAmountStringSchema,
    montant_ttc: tndAmountStringSchema,
    validated_at: z.string().datetime()
  })
});

export const commercialDeliveryNoteCancelledEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.delivery_note.cancelled"),
  payload: z.object({
    delivery_note_id: z.string().uuid(),
    numero_bl: z.string().min(1),
    type_document: z.enum(["BON_LIVRAISON", "PV_RECEPTION"]),
    source_order_id: z.string().uuid().nullable().optional(),
    customer_id: z.string().uuid(),
    motif_annulation: z.string().min(10),
    cancelled_at: z.string().datetime()
  })
});

export const commercialDeliveryNoteInvoicedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.delivery_note.invoiced"),
  payload: z.object({
    delivery_note_id: z.string().uuid(),
    numero_bl: z.string().min(1),
    invoice_id: z.string().uuid(),
    invoice_number: z.string().min(1),
    customer_id: z.string().uuid(),
    new_status: z.enum(["FACTURE_PARTIELLEMENT", "FACTURE"])
  })
});

export const commercialInvoiceCreatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.invoice.created"),
  payload: z.object({
    invoice_id: z.string().uuid(),
    customer_id: z.string().uuid(),
    source_quote_id: z.string().uuid().nullable().optional(),
    source_delivery_note_ids: z.array(z.string().uuid()).optional(),
    source_order_ids: z.array(z.string().uuid()).optional(),
    billing_mode: z
      .enum(["DELIVERED_ONLY", "ORDER_REMAINING", "FROM_DELIVERY_NOTES", "FROM_QUOTE", "DIRECT"])
      .optional(),
    duplicated_from_invoice_id: z.string().uuid().nullable().optional(),
    valant_bl: z.boolean().optional(),
    total_ttc: tndAmountStringSchema
  })
});

export const commercialInvoiceValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.invoice.validated"),
  payload: z.object({
    invoice_id: z.string().uuid(),
    invoice_number: z.string().min(1),
    customer_id: z.string().uuid(),
    source_delivery_note_ids: z.array(z.string().uuid()).optional(),
    total_ht: tndAmountStringSchema,
    total_fodec: tndAmountStringSchema,
    total_tva: tndAmountStringSchema,
    stamp_duty: tndAmountStringSchema,
    total_ttc: tndAmountStringSchema,
    vat_suspended: z.boolean().optional(),
    validated_at: z.string().datetime()
  })
});

export const commercialInvoiceValidationCancelledEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.invoice.validation_cancelled"),
  payload: z.object({
    invoice_id: z.string().uuid(),
    invoice_number: z.string().min(1),
    customer_id: z.string().uuid(),
    total_ttc: tndAmountStringSchema,
    motif_rejet_id: z.string().uuid().nullable().optional(),
    commentaire: z.string().nullable().optional()
  })
});

export const commercialCreditNoteCreatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.credit_note.created"),
  payload: z.object({
    credit_note_id: z.string().uuid(),
    credit_note_number: z.string().min(1),
    original_invoice_id: z.string().uuid(),
    total_ttc: tndAmountStringSchema,
    reason: z.string().min(1)
  })
});

export const commercialCreditNoteValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.credit_note.validated"),
  payload: z.object({
    credit_note_id: z.string().uuid(),
    credit_note_number: z.string().min(1),
    customer_id: z.string().uuid(),
    type_avoir: z.enum(["FULL", "PARTIAL"]),
    total_ttc: tndAmountStringSchema,
    refund_stamp_duty: z.boolean(),
    reouvrirSourcePourRefacturation: z.boolean().default(false),
    sourcesReouvertes: z.boolean().default(false),
    reopenedDeliveryNoteIds: z.array(z.string().uuid()).default([]),
    reopenedOrderIds: z.array(z.string().uuid()).default([]),
    reopenedQuoteIds: z.array(z.string().uuid()).default([]),
    allocations: z
      .array(
        z.object({
          facture_id: z.string().uuid(),
          montant_affecte_tnd: tndAmountStringSchema
        })
      )
      .min(1),
    validated_at: z.string().datetime()
  })
});

export const commercialCreditNoteSourcesReopenedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.credit_note.sources_reopened"),
  payload: z.object({
    credit_note_id: z.string().uuid(),
    credit_note_number: z.string().min(1),
    customer_id: z.string().uuid(),
    motif_reouverture_sources: z.string().min(10),
    reopened_delivery_note_ids: z.array(z.string().uuid()).default([]),
    reopened_order_ids: z.array(z.string().uuid()).default([]),
    reopened_quote_ids: z.array(z.string().uuid()).default([]),
    reopened_at: z.string().datetime()
  })
});

export const commercialPaymentRecordedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.recorded"),
  payload: z.object({
    payment_id: z.string().uuid(),
    numero_reglement: z.string().min(1),
    customer_id: z.string().uuid(),
    mode_reglement: z.enum(["ESPECES", "VIREMENT", "CHEQUE", "EFFET_TRAITE"]),
    statut: z.enum(["EN_PORTEFEUILLE", "ENCAISSE"]),
    compte_tresorerie_id: z.string().uuid().nullable().optional(),
    session_caisse_id: z.string().uuid().nullable().optional(),
    montant_encaisse_tnd: tndAmountStringSchema,
    montant_rs_tnd: tndAmountStringSchema,
    montant_total_tnd: tndAmountStringSchema,
    montant_lettre_tnd: tndAmountStringSchema,
    solde_non_lettre_tnd: tndAmountStringSchema,
    alerte_plafond_especes: z.boolean(),
    date_reglement: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  })
});

export const commercialPaymentAllocatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.allocated"),
  payload: z.object({
    payment_id: z.string().uuid(),
    numero_reglement: z.string().min(1),
    customer_id: z.string().uuid(),
    solde_non_lettre_tnd: tndAmountStringSchema,
    allocations: z
      .array(
        z.object({
          allocation_id: z.string().uuid(),
          invoice_id: z.string().uuid(),
          montant_impute_tnd: tndAmountStringSchema
        })
      )
      .min(1)
  })
});

export const commercialPaymentDeallocatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.deallocated"),
  payload: z.object({
    payment_id: z.string().uuid(),
    allocation_id: z.string().uuid(),
    invoice_id: z.string().uuid(),
    customer_id: z.string().uuid(),
    montant_desimpute_tnd: tndAmountStringSchema,
    motif: z.string().min(1)
  })
});

export const commercialPaymentCancelledEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.cancelled"),
  payload: z.object({
    payment_id: z.string().uuid(),
    numero_reglement: z.string().min(1),
    customer_id: z.string().uuid(),
    motif: z.string().min(1),
    cancelled_at: z.string().datetime()
  })
});

export const commercialPaymentWithholdingCertReceivedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.withholding_cert_received"),
  payload: z.object({
    payment_id: z.string().uuid(),
    numero_reglement: z.string().min(1),
    customer_id: z.string().uuid(),
    montant_rs_tnd: tndAmountStringSchema,
    numero_certificat_rs: z.string().min(1),
    date_certificat_rs: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  })
});

export const commercialPaymentClearedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.cleared"),
  payload: z.object({
    payment_id: z.string().uuid(),
    numero_reglement: z.string().min(1),
    customer_id: z.string().uuid(),
    compte_banque_id: z.string().uuid(),
    bordereau_id: z.string().uuid().nullable().optional(),
    montant_encaisse_tnd: tndAmountStringSchema,
    frais_bancaires_tnd: tndAmountStringSchema,
    encours_libere_tnd: tndAmountStringSchema.optional(),
    was_represented: z.boolean(),
    reliquat_impaye_solde_tnd: tndAmountStringSchema.optional(),
    date_encaissement: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  })
});

export const commercialPaymentBouncedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.bounced"),
  payload: z.object({
    payment_id: z.string().uuid(),
    numero_reglement: z.string().min(1),
    customer_id: z.string().uuid(),
    bordereau_id: z.string().uuid().nullable().optional(),
    montant_encaisse_tnd: tndAmountStringSchema,
    politique_impaye_appliquee: z.enum(["SUIVI_PIECE", "REOUVERTURE_FACTURE"]),
    reliquat_impaye_tnd: tndAmountStringSchema,
    frais_rejet_tnd: tndAmountStringSchema,
    nb_rejets: z.number().int().min(1),
    rs_action: z.enum(["NONE", "KEPT_ACTIVE", "CANCELLED_AUTO"]),
    motif_rejet_id: z.string().uuid().nullable().optional(),
    motif_rejet: z.string().min(1),
    date_rejet: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    encours_restaure_tnd: tndAmountStringSchema.optional(),
    reopened_invoices: z.array(
      z.object({
        invoice_id: z.string().uuid(),
        new_reliquat_tnd: tndAmountStringSchema,
        new_statut_reglement: z.enum(["NON_REGLEE", "REGLEE_PARTIELLEMENT"])
      })
    )
  })
});

export const commercialPaymentRepresentedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.represented"),
  payload: z.object({
    payment_id: z.string().uuid(),
    numero_reglement: z.string().min(1),
    customer_id: z.string().uuid(),
    bordereau_id: z.string().uuid(),
    numero_bordereau: z.string().min(1),
    compte_banque_id: z.string().uuid(),
    montant_encaisse_tnd: tndAmountStringSchema,
    nb_rejets_precedents: z.number().int().min(1)
  })
});

export const commercialPaymentRegularizedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.regularized"),
  payload: z.object({
    regularization_id: z.string().uuid(),
    regularization_payment_id: z.string().uuid(),
    bounced_payment_id: z.string().uuid(),
    customer_id: z.string().uuid(),
    montant_impute_tnd: tndAmountStringSchema,
    nouveau_reliquat_impaye_tnd: tndAmountStringSchema,
    bounced_payment_new_status: z.enum(["IMPAYE", "REGULARISE"])
  })
});

export const commercialPaymentWithholdingCancelledEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.payment.withholding_cancelled"),
  payload: z.object({
    payment_id: z.string().uuid(),
    withholding_tax_id: z.string().uuid(),
    numero_reglement: z.string().min(1),
    customer_id: z.string().uuid(),
    montant_rs_tnd: tndAmountStringSchema,
    motif: z.string().min(1),
    cancelled_at: z.string().datetime()
  })
});

export const commercialRemittanceCreatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.remittance.created"),
  payload: z.object({
    remittance_id: z.string().uuid(),
    compte_banque_id: z.string().uuid(),
    type_bordereau: z.enum(["CHEQUE", "EFFET_ENCAISSEMENT", "EFFET_ESCOMPTE"]),
    nb_pieces: z.number().int().min(1),
    montant_total_tnd: tndAmountStringSchema
  })
});

export const commercialRemittanceSubmittedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.remittance.submitted"),
  payload: z.object({
    remittance_id: z.string().uuid(),
    numero_bordereau: z.string().min(1),
    compte_banque_id: z.string().uuid(),
    type_bordereau: z.enum(["CHEQUE", "EFFET_ENCAISSEMENT", "EFFET_ESCOMPTE"]),
    date_remise: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    nb_pieces: z.number().int().min(1),
    montant_total_tnd: tndAmountStringSchema,
    payment_ids: z.array(z.string().uuid()),
    represented_payment_ids: z.array(z.string().uuid()).optional()
  })
});

export const commercialRemittanceRevertedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.remittance.reverted"),
  payload: z.object({
    remittance_id: z.string().uuid(),
    numero_bordereau: z.string().min(1),
    reverted_payment_ids: z.array(z.string().uuid()),
    reverted_at: z.string().datetime()
  })
});

export const commercialRemittanceClosedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.remittance.closed"),
  payload: z.object({
    remittance_id: z.string().uuid(),
    numero_bordereau: z.string().min(1),
    nb_cleared: z.number().int().min(0),
    nb_bounced: z.number().int().min(0),
    closed_at: z.string().datetime()
  })
});

export const commercialStockMovementRecordedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.stock.movement.recorded"),
  payload: z.object({
    movement_id: z.string().uuid(),
    depot_id: z.string().uuid(),
    article_id: z.string().uuid(),
    type_mouvement: z.enum([
      "INITIALISATION",
      "ENTREE_ACHAT",
      "RETOUR_CLIENT",
      "TRANSFERT_ENTREE",
      "INVENTAIRE_PLUS",
      "ANNULATION_SORTIE",
      "AJUSTEMENT_ENTREE",
      "LIVRAISON",
      "CONSOMMATION",
      "RETOUR_FOURNISSEUR",
      "TRANSFERT_SORTIE",
      "INVENTAIRE_MOINS",
      "ANNULATION_ENTREE",
      "AJUSTEMENT_SORTIE"
    ]),
    sens: z.enum(["ENTREE", "SORTIE"]),
    quantite: z.string().regex(/^-?\d+\.\d{3}$/),
    cout_unitaire_tnd: tndAmountStringSchema,
    cump_apres_tnd: tndAmountStringSchema,
    stock_apres: z.string().regex(/^-?\d+\.\d{3}$/),
    source_doc_type: z.string().min(1),
    source_doc_id: z.string().uuid().nullable().optional(),
    mouvement_origine_id: z.string().uuid().nullable().optional(),
    alerte_stock_negatif: z.boolean().optional()
  })
});

export const commercialStockTransferValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.stock.transfer.validated"),
  payload: z.object({
    transfer_id: z.string().uuid(),
    numero_transfert: z.string().min(1),
    depot_source_id: z.string().uuid(),
    depot_destination_id: z.string().uuid(),
    nb_lignes: z.number().int().min(1)
  })
});

export const commercialStockInventoryValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.stock.inventory.validated"),
  payload: z.object({
    inventory_id: z.string().uuid(),
    numero_inventaire: z.string().min(1),
    depot_id: z.string().uuid(),
    nb_lignes_ecart: z.number().int().min(0)
  })
});

export const commercialStockFiscalYearClosedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.stock.fiscal_year.closed"),
  payload: z.object({
    exercice: z.number().int().min(2000).max(2100),
    date_cloture: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    nb_lignes_figees: z.number().int().min(0),
    valeur_totale_tnd: tndAmountStringSchema
  })
});

export const commercialPurchaseOrderValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.purchase.order.validated"),
  payload: z.object({
    purchase_order_id: z.string().uuid(),
    numero_commande: z.string().min(1),
    fournisseur_id: z.string().uuid(),
    total_ttc: tndAmountStringSchema
  })
});

export const commercialPurchaseReceiptValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.purchase.receipt.validated"),
  payload: z.object({
    goods_receipt_id: z.string().uuid(),
    numero_br: z.string().min(1),
    fournisseur_id: z.string().uuid(),
    depot_id: z.string().uuid(),
    commande_id: z.string().uuid().nullable().optional(),
    total_net_ht: tndAmountStringSchema,
    total_ttc: tndAmountStringSchema,
    stock_mouvement_genere: z.boolean()
  })
});

export const commercialPurchaseInvoiceValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.purchase.invoice.validated"),
  payload: z.object({
    supplier_invoice_id: z.string().uuid(),
    numero_interne: z.string().min(1),
    numero_facture_fournisseur: z.string().min(1),
    fournisseur_id: z.string().uuid(),
    net_a_payer_ttc: tndAmountStringSchema,
    stock_mouvement_genere: z.boolean()
  })
});

export const commercialPurchaseCreditNoteValidatedEventSchema = baseEventEnvelopeSchema.extend({
  event_type: z.literal("commercial.purchase.credit_note.validated"),
  payload: z.object({
    supplier_credit_note_id: z.string().uuid(),
    numero_interne: z.string().min(1),
    fournisseur_id: z.string().uuid(),
    facture_origine_id: z.string().uuid().nullable().optional(),
    retour_stock: z.boolean(),
    montant_ttc: tndAmountStringSchema
  })
});

export const commercialEventSchema = z.discriminatedUnion("event_type", [
  commercialReferentialCreatedEventSchema,
  commercialReferentialUpdatedEventSchema,
  commercialReferentialStatusChangedEventSchema,
  commercialReferentialVocabularyChildrenLinkedEventSchema,
  commercialReferentialVocabularyChildUnlinkedEventSchema,
  commercialReferentialPricingPeriodOpenedEventSchema,
  commercialQuoteCreatedEventSchema,
  commercialQuoteSubmittedEventSchema,
  commercialQuoteValidatedEventSchema,
  commercialQuoteRejectedEventSchema,
  commercialQuoteExpiredEventSchema,
  commercialQuoteExpirationUnlockedEventSchema,
  commercialQuoteConvertedEventSchema,
  commercialOrderCreatedEventSchema,
  commercialOrderCreditBlockedEventSchema,
  commercialOrderCreditUnblockedEventSchema,
  commercialOrderClosedEventSchema,
  commercialOrderCancelledEventSchema,
  commercialDeliveryNoteCreatedEventSchema,
  commercialDeliveryNoteValidatedEventSchema,
  commercialDeliveryNoteCancelledEventSchema,
  commercialDeliveryNoteInvoicedEventSchema,
  commercialInvoiceCreatedEventSchema,
  commercialInvoiceValidatedEventSchema,
  commercialInvoiceValidationCancelledEventSchema,
  commercialCreditNoteCreatedEventSchema,
  commercialCreditNoteValidatedEventSchema,
  commercialCreditNoteSourcesReopenedEventSchema,
  commercialPaymentRecordedEventSchema,
  commercialPaymentAllocatedEventSchema,
  commercialPaymentDeallocatedEventSchema,
  commercialPaymentCancelledEventSchema,
  commercialPaymentWithholdingCertReceivedEventSchema,
  commercialPaymentClearedEventSchema,
  commercialPaymentBouncedEventSchema,
  commercialPaymentRepresentedEventSchema,
  commercialPaymentRegularizedEventSchema,
  commercialPaymentWithholdingCancelledEventSchema,
  commercialRemittanceCreatedEventSchema,
  commercialRemittanceSubmittedEventSchema,
  commercialRemittanceRevertedEventSchema,
  commercialRemittanceClosedEventSchema,
  commercialStockMovementRecordedEventSchema,
  commercialStockTransferValidatedEventSchema,
  commercialStockInventoryValidatedEventSchema,
  commercialStockFiscalYearClosedEventSchema,
  commercialPurchaseOrderValidatedEventSchema,
  commercialPurchaseReceiptValidatedEventSchema,
  commercialPurchaseInvoiceValidatedEventSchema,
  commercialPurchaseCreditNoteValidatedEventSchema
]);

export type CommercialReferentialCreatedEvent = z.infer<
  typeof commercialReferentialCreatedEventSchema
>;
export type CommercialReferentialUpdatedEvent = z.infer<
  typeof commercialReferentialUpdatedEventSchema
>;
export type CommercialReferentialStatusChangedEvent = z.infer<
  typeof commercialReferentialStatusChangedEventSchema
>;
export type CommercialReferentialVocabularyChildrenLinkedEvent = z.infer<
  typeof commercialReferentialVocabularyChildrenLinkedEventSchema
>;
export type CommercialReferentialVocabularyChildUnlinkedEvent = z.infer<
  typeof commercialReferentialVocabularyChildUnlinkedEventSchema
>;
export type CommercialReferentialPricingPeriodOpenedEvent = z.infer<
  typeof commercialReferentialPricingPeriodOpenedEventSchema
>;
export type CommercialQuoteCreatedEvent = z.infer<typeof commercialQuoteCreatedEventSchema>;
export type CommercialQuoteSubmittedEvent = z.infer<typeof commercialQuoteSubmittedEventSchema>;
export type CommercialQuoteValidatedEvent = z.infer<typeof commercialQuoteValidatedEventSchema>;
export type CommercialQuoteRejectedEvent = z.infer<typeof commercialQuoteRejectedEventSchema>;
export type CommercialQuoteExpiredEvent = z.infer<typeof commercialQuoteExpiredEventSchema>;
export type CommercialQuoteExpirationUnlockedEvent = z.infer<
  typeof commercialQuoteExpirationUnlockedEventSchema
>;
export type CommercialQuoteConvertedEvent = z.infer<typeof commercialQuoteConvertedEventSchema>;
export type CommercialOrderCreatedEvent = z.infer<typeof commercialOrderCreatedEventSchema>;
export type CommercialOrderCreditBlockedEvent = z.infer<
  typeof commercialOrderCreditBlockedEventSchema
>;
export type CommercialOrderCreditUnblockedEvent = z.infer<
  typeof commercialOrderCreditUnblockedEventSchema
>;
export type CommercialOrderClosedEvent = z.infer<typeof commercialOrderClosedEventSchema>;
export type CommercialOrderCancelledEvent = z.infer<typeof commercialOrderCancelledEventSchema>;
export type CommercialDeliveryNoteCreatedEvent = z.infer<
  typeof commercialDeliveryNoteCreatedEventSchema
>;
export type CommercialDeliveryNoteValidatedEvent = z.infer<
  typeof commercialDeliveryNoteValidatedEventSchema
>;
export type CommercialDeliveryNoteCancelledEvent = z.infer<
  typeof commercialDeliveryNoteCancelledEventSchema
>;
export type CommercialDeliveryNoteInvoicedEvent = z.infer<
  typeof commercialDeliveryNoteInvoicedEventSchema
>;
export type CommercialInvoiceCreatedEvent = z.infer<typeof commercialInvoiceCreatedEventSchema>;
export type CommercialInvoiceValidatedEvent = z.infer<typeof commercialInvoiceValidatedEventSchema>;
export type CommercialInvoiceValidationCancelledEvent = z.infer<
  typeof commercialInvoiceValidationCancelledEventSchema
>;
export type CommercialCreditNoteCreatedEvent = z.infer<typeof commercialCreditNoteCreatedEventSchema>;
export type CommercialCreditNoteValidatedEvent = z.infer<typeof commercialCreditNoteValidatedEventSchema>;
export type CommercialCreditNoteSourcesReopenedEvent = z.infer<
  typeof commercialCreditNoteSourcesReopenedEventSchema
>;
export type CommercialPaymentRecordedEvent = z.infer<typeof commercialPaymentRecordedEventSchema>;
export type CommercialPaymentAllocatedEvent = z.infer<
  typeof commercialPaymentAllocatedEventSchema
>;
export type CommercialPaymentDeallocatedEvent = z.infer<
  typeof commercialPaymentDeallocatedEventSchema
>;
export type CommercialPaymentCancelledEvent = z.infer<
  typeof commercialPaymentCancelledEventSchema
>;
export type CommercialPaymentWithholdingCertReceivedEvent = z.infer<
  typeof commercialPaymentWithholdingCertReceivedEventSchema
>;
export type CommercialPaymentClearedEvent = z.infer<typeof commercialPaymentClearedEventSchema>;
export type CommercialPaymentBouncedEvent = z.infer<typeof commercialPaymentBouncedEventSchema>;
export type CommercialPaymentRepresentedEvent = z.infer<
  typeof commercialPaymentRepresentedEventSchema
>;
export type CommercialPaymentRegularizedEvent = z.infer<
  typeof commercialPaymentRegularizedEventSchema
>;
export type CommercialPaymentWithholdingCancelledEvent = z.infer<
  typeof commercialPaymentWithholdingCancelledEventSchema
>;
export type CommercialRemittanceCreatedEvent = z.infer<
  typeof commercialRemittanceCreatedEventSchema
>;
export type CommercialRemittanceSubmittedEvent = z.infer<
  typeof commercialRemittanceSubmittedEventSchema
>;
export type CommercialRemittanceRevertedEvent = z.infer<
  typeof commercialRemittanceRevertedEventSchema
>;
export type CommercialRemittanceClosedEvent = z.infer<typeof commercialRemittanceClosedEventSchema>;
export type CommercialStockMovementRecordedEvent = z.infer<
  typeof commercialStockMovementRecordedEventSchema
>;
export type CommercialStockTransferValidatedEvent = z.infer<
  typeof commercialStockTransferValidatedEventSchema
>;
export type CommercialStockInventoryValidatedEvent = z.infer<
  typeof commercialStockInventoryValidatedEventSchema
>;
export type CommercialStockFiscalYearClosedEvent = z.infer<
  typeof commercialStockFiscalYearClosedEventSchema
>;
export type CommercialPurchaseOrderValidatedEvent = z.infer<
  typeof commercialPurchaseOrderValidatedEventSchema
>;
export type CommercialPurchaseReceiptValidatedEvent = z.infer<
  typeof commercialPurchaseReceiptValidatedEventSchema
>;
export type CommercialPurchaseInvoiceValidatedEvent = z.infer<
  typeof commercialPurchaseInvoiceValidatedEventSchema
>;
export type CommercialPurchaseCreditNoteValidatedEvent = z.infer<
  typeof commercialPurchaseCreditNoteValidatedEventSchema
>;
export type CommercialEvent = z.infer<typeof commercialEventSchema>;

export const kafkaEventSchema = z.discriminatedUnion("event_type", [
  authUserLoggedInEventSchema,
  authUserLoginFailedEventSchema,
  authTenantCreatedEventSchema,
  authPermissionsUpdatedEventSchema,
  commercialReferentialCreatedEventSchema,
  commercialReferentialUpdatedEventSchema,
  commercialReferentialStatusChangedEventSchema,
  commercialReferentialVocabularyChildrenLinkedEventSchema,
  commercialReferentialVocabularyChildUnlinkedEventSchema,
  commercialReferentialPricingPeriodOpenedEventSchema,
  commercialQuoteCreatedEventSchema,
  commercialQuoteSubmittedEventSchema,
  commercialQuoteValidatedEventSchema,
  commercialQuoteRejectedEventSchema,
  commercialQuoteExpiredEventSchema,
  commercialQuoteExpirationUnlockedEventSchema,
  commercialQuoteConvertedEventSchema,
  commercialOrderCreatedEventSchema,
  commercialOrderCreditBlockedEventSchema,
  commercialOrderCreditUnblockedEventSchema,
  commercialOrderClosedEventSchema,
  commercialOrderCancelledEventSchema,
  commercialDeliveryNoteCreatedEventSchema,
  commercialDeliveryNoteValidatedEventSchema,
  commercialDeliveryNoteCancelledEventSchema,
  commercialDeliveryNoteInvoicedEventSchema,
  commercialInvoiceCreatedEventSchema,
  commercialInvoiceValidatedEventSchema,
  commercialInvoiceValidationCancelledEventSchema,
  commercialCreditNoteCreatedEventSchema,
  commercialCreditNoteValidatedEventSchema,
  commercialCreditNoteSourcesReopenedEventSchema,
  commercialPaymentRecordedEventSchema,
  commercialPaymentAllocatedEventSchema,
  commercialPaymentDeallocatedEventSchema,
  commercialPaymentCancelledEventSchema,
  commercialPaymentWithholdingCertReceivedEventSchema,
  commercialPaymentClearedEventSchema,
  commercialPaymentBouncedEventSchema,
  commercialPaymentRepresentedEventSchema,
  commercialPaymentRegularizedEventSchema,
  commercialPaymentWithholdingCancelledEventSchema,
  commercialRemittanceCreatedEventSchema,
  commercialRemittanceSubmittedEventSchema,
  commercialRemittanceRevertedEventSchema,
  commercialRemittanceClosedEventSchema,
  commercialStockMovementRecordedEventSchema,
  commercialStockTransferValidatedEventSchema,
  commercialStockInventoryValidatedEventSchema,
  commercialStockFiscalYearClosedEventSchema,
  commercialPurchaseOrderValidatedEventSchema,
  commercialPurchaseReceiptValidatedEventSchema,
  commercialPurchaseInvoiceValidatedEventSchema,
  commercialPurchaseCreditNoteValidatedEventSchema
]);

export type KafkaEvent = z.infer<typeof kafkaEventSchema>;
