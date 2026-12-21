import { z } from "zod";

const tndAmountSchema = z
  .string()
  .regex(/^\d+\.\d{3}$/, "Le montant doit être au format exact TND à 3 décimales (ex. 500.000)");

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format de date attendu : YYYY-MM-DD");

export const treasuryAccountTypeSchema = z.enum(["CAISSE", "BANQUE"]);
export const activeStatusSchema = z.enum(["ACTIF", "INACTIF"]);
export const treasuryMovementTypeSchema = z.enum([
  "ENCAISSEMENT",
  "REMISE_BANQUE",
  "REJET_IMPAYE",
  "APPOINT_ENTREE",
  "RETRAIT_TRANSFERT",
  "ECART_CAISSE"
]);

export const treasuryAccountIdParamsSchema = z.object({
  id: z.string().uuid()
});

export const listTreasuryAccountsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  q: z.string().trim().max(120).optional(),
  type_compte: treasuryAccountTypeSchema.optional(),
  statut: activeStatusSchema.optional(),
  gestion_session_requise: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional()
});

export const listTreasuryMovementsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  date_debut: isoDateSchema.optional(),
  date_fin: isoDateSchema.optional(),
  type_mouvement: treasuryMovementTypeSchema.optional()
});

export const createTreasuryAccountBodySchema = z
  .object({
    code: z.string().trim().min(1).max(30),
    libelle_fr: z.string().trim().min(1).max(150),
    libelle_ar: z.string().trim().max(150).nullable().optional(),
    type_compte: treasuryAccountTypeSchema,
    devise: z.literal("TND").default("TND"),
    banque_nom: z.string().trim().max(120).nullable().optional(),
    rib_iban: z.string().trim().max(34).nullable().optional(),
    agence: z.string().trim().max(120).nullable().optional(),
    solde_initial_tnd: tndAmountSchema.default("0.000"),
    gestion_session_requise: z.boolean().default(false)
  })
  .strict();

export const updateTreasuryAccountBodySchema = z
  .object({
    code: z.string().trim().min(1).max(30).optional(),
    libelle_fr: z.string().trim().min(1).max(150).optional(),
    libelle_ar: z.string().trim().max(150).nullable().optional(),
    type_compte: treasuryAccountTypeSchema.optional(),
    banque_nom: z.string().trim().max(120).nullable().optional(),
    rib_iban: z.string().trim().max(34).nullable().optional(),
    agence: z.string().trim().max(120).nullable().optional(),
    solde_initial_tnd: tndAmountSchema.optional(),
    gestion_session_requise: z.boolean().optional(),
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export const updateTreasuryAccountStatusBodySchema = z
  .object({
    statut: activeStatusSchema,
    version_lock: z.number().int().min(1).optional()
  })
  .strict();

export type TreasuryAccountIdParams = z.infer<typeof treasuryAccountIdParamsSchema>;
export type ListTreasuryAccountsQuery = z.infer<typeof listTreasuryAccountsQuerySchema>;
export type ListTreasuryMovementsQuery = z.infer<typeof listTreasuryMovementsQuerySchema>;
export type CreateTreasuryAccountBody = z.infer<typeof createTreasuryAccountBodySchema>;
export type UpdateTreasuryAccountBody = z.infer<typeof updateTreasuryAccountBodySchema>;
export type UpdateTreasuryAccountStatusBody = z.infer<typeof updateTreasuryAccountStatusBodySchema>;
