import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PrismaClient } from "./generated/prisma/index.js";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import { PrismaPaymentsRepository } from "./modules/payments/payments.repository.js";
import { PrismaSystemParametersRepository } from "./modules/system-parameters/system-parameters.repository.js";
import { PrismaTreasuryAccountsRepository } from "./modules/treasury-accounts/treasury-accounts.repository.js";
import { PrismaTreasuryRemittancesRepository } from "./modules/treasury-remittances/treasury-remittances.repository.js";

const DB_URL =
  process.env["COMMERCIAL_DATABASE_URL"] ??
  "postgresql://commercial_user:commercial_dev_password@localhost:5432/commercial_db?schema=public";

const TENANT_A = crypto.randomUUID();
const TENANT_B = crypto.randomUUID();
const USER_A = crypto.randomUUID();
const USER_B = crypto.randomUUID();

function headersFor(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

describe("Treasury & Payments Lot 2 — Portfolio, Remittances, Clear/Bounce, Regularizations & RS", () => {
  let testPrisma: PrismaClient;
  let app: FastifyInstance;
  let publisher: InMemoryCommercialEventPublisher;

  let bankAId: string;
  let cashAId: string;
  let customerAId: string;
  let sectorAId: string;
  let paymentTermAId: string;
  let paramPolicyId: string;
  let paramEncoursId: string;

  async function seedTenantBase(tenantId: string, userId: string) {
    const vocabType = await testPrisma.vocabularyType.create({
      data: {
        tenant_id: tenantId,
        code: "TYPE_ENTITE",
        libelle_fr: "Type Entité",
        created_by: userId,
        updated_by: userId
      }
    });
    const vocab = await testPrisma.vocabulary.create({
      data: {
        tenant_id: tenantId,
        type_vocabulaire_id: vocabType.id,
        code: "ZONE",
        libelle_fr: "Zone",
        created_by: userId,
        updated_by: userId
      }
    });
    const sector = await testPrisma.sectorZone.create({
      data: {
        tenant_id: tenantId,
        code: "TUNIS",
        libelle_fr: "Grand Tunis",
        type_entite_id: vocab.id,
        path: "/TUNIS",
        created_by: userId,
        updated_by: userId
      }
    });
    const category = await testPrisma.customerCategory.create({
      data: {
        tenant_id: tenantId,
        code: "PME",
        libelle_fr: "PME",
        created_by: userId,
        updated_by: userId
      }
    });
    const term = await testPrisma.paymentTerm.create({
      data: {
        tenant_id: tenantId,
        code: "CHQ-30",
        libelle_fr: "Chèque 30j",
        mode_reglement: "CHEQUE",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 30,
        nb_echeances: 1,
        tranches_json: [{ numero: 1, pourcentage: 100, jours: 30 }],
        taux_rs_defaut: "1.00",
        created_by: userId,
        updated_by: userId
      }
    });
    const customer = await testPrisma.customer.create({
      data: {
        tenant_id: tenantId,
        code_client: "CLI-LOT2",
        raison_sociale: "Société Test Lot 2 SARL",
        matricule_fiscal: "1234567/A/M/000",
        email_facturation: "fact@lot2.tn",
        telephone: "+21671000000",
        adresse: "Tunis",
        categorie_client_id: category.id,
        niveau_risque: "SOLVABLE",
        secteur_zone_id: sector.id,
        commercial_user_id: userId,
        modalite_paiement_id: term.id,
        encours_autorise_tnd: "100000.000",
        encours_consomme_tnd: "0.000",
        created_by: userId,
        updated_by: userId
      }
    });

    const paramPolicy = await testPrisma.generalParameter.create({
      data: {
        tenant_id: tenantId,
        code: "POLITIQUE_TRAITEMENT_IMPAYE",
        libelle_fr: "Politique impayés",
        type_valeur: "STRING",
        valeur_string: "SUIVI_PIECE",
        modifiable: true,
        created_by: userId,
        updated_by: userId
      }
    });

    const paramEncours = await testPrisma.generalParameter.create({
      data: {
        tenant_id: tenantId,
        code: "ENCOURS_LIBERATION_CHEQUE_TRAITE",
        libelle_fr: "Libération encours",
        type_valeur: "STRING",
        valeur_string: "A_L_ENCAISSEMENT",
        modifiable: true,
        created_by: userId,
        updated_by: userId
      }
    });

    const bank = await testPrisma.treasuryAccount.create({
      data: {
        tenant_id: tenantId,
        code: "BIAT-01",
        libelle_fr: "Compte BIAT Principal",
        type_compte: "BANQUE",
        banque_nom: "BIAT",
        agence: "Les Berges du Lac",
        rib_iban: "08001000123456789012",
        solde_initial_tnd: "5000.000",
        solde_courant_tnd: "5000.000",
        created_by: userId,
        updated_by: userId
      }
    });

    const cash = await testPrisma.treasuryAccount.create({
      data: {
        tenant_id: tenantId,
        code: "CAISSE-01",
        libelle_fr: "Caisse Principale",
        type_compte: "CAISSE",
        solde_initial_tnd: "1000.000",
        solde_courant_tnd: "1000.000",
        created_by: userId,
        updated_by: userId
      }
    });

    return { sector, term, customer, paramPolicy, paramEncours, bank, cash };
  }

  async function createValidatedInvoice(
    tenantId: string,
    userId: string,
    customerId: string,
    sectorId: string,
    termId: string,
    ref: string,
    amountTnd: string
  ) {
    const inv = await testPrisma.salesInvoice.create({
      data: {
        tenant_id: tenantId,
        reference_facture: ref,
        has_legal_number: true,
        exercice_comptable: 2026,
        client_id: customerId,
        secteur_zone_id: sectorId,
        modalite_paiement_id: termId,
        date_facture: new Date("2026-06-01T00:00:00.000Z"),
        date_echeance: new Date("2026-06-30T00:00:00.000Z"),
        montant_ht: amountTnd,
        montant_ttc: amountTnd,
        net_a_payer_ttc: amountTnd,
        montant_regle_tnd: "0.000",
        reliquat_tnd: amountTnd,
        client_snapshot_json: { raison_sociale: "Société Test Lot 2 SARL" },
        statut_facture: "VALIDEE",
        statut_reglement: "NON_REGLEE",
        created_by: userId,
        updated_by: userId,
        echeancier: {
          create: {
            tenant_id: tenantId,
            numero_tranche: 1,
            pourcentage: "100.00",
            date_echeance: new Date("2026-06-30T00:00:00.000Z"),
            montant_tnd: amountTnd,
            montant_regle_tnd: "0.000",
            statut: "EN_ATTENTE"
          }
        }
      }
    });
    return inv;
  }

  async function cleanupTenant(tenantId: string) {
    await testPrisma.paymentRegularization.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.bankRemittanceLine.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.treasuryMovement.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.bankRemittance.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.paymentAllocation.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.withholdingTax.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.customerPayment.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.paymentSchedule.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.salesInvoice.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.treasuryAccount.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.customer.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.paymentTerm.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.customerCategory.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.sectorZone.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.vocabulary.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.vocabularyType.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.generalParameter.deleteMany({ where: { tenant_id: tenantId } });
    await testPrisma.documentSequence.deleteMany({ where: { tenant_id: tenantId } });
  }

  beforeAll(async () => {
    testPrisma = new PrismaClient({ datasources: { db: { url: DB_URL } } });
    await testPrisma.$connect();

    publisher = new InMemoryCommercialEventPublisher();
    app = buildApp({
      eventPublisher: publisher,
      systemParametersRepository: new PrismaSystemParametersRepository(testPrisma),
      treasuryAccountsRepository: new PrismaTreasuryAccountsRepository(testPrisma),
      paymentsRepository: new PrismaPaymentsRepository(testPrisma),
      treasuryRemittancesRepository: new PrismaTreasuryRemittancesRepository(testPrisma)
    });

    const baseA = await seedTenantBase(TENANT_A, USER_A);
    bankAId = baseA.bank.id;
    cashAId = baseA.cash.id;
    customerAId = baseA.customer.id;
    sectorAId = baseA.sector.id;
    paymentTermAId = baseA.term.id;
    paramPolicyId = baseA.paramPolicy.id;
    paramEncoursId = baseA.paramEncours.id;

    await seedTenantBase(TENANT_B, USER_B);
  });

  afterAll(async () => {
    await cleanupTenant(TENANT_A);
    await cleanupTenant(TENANT_B);
    await app.close();
    await testPrisma.$disconnect();
  });

  it("validates POLITIQUE_TRAITEMENT_IMPAYE enum values and rejects invalid strings", async () => {
    const resInvalid = await app.inject({
      method: "PATCH",
      url: `/api/referentials/parameters/${paramPolicyId}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { valeur_string: "INVALID_POLICY" }
    });
    expect(resInvalid.statusCode).toBe(400);
    expect(resInvalid.json().code).toBe("ERR-PARAM-INVALID-ENUM-VALUE");
  });

  it("AC-REM-01 & AC-REM-03: cheque remittance lifecycle, homogeneity checks, PDF generation, unit clear & auto-close", async () => {
    await testPrisma.customer.update({
      where: { id: customerAId },
      data: { encours_consomme_tnd: "1500.000" }
    });
    const fac20 = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      customerAId,
      sectorAId,
      paymentTermAId,
      "FAC-2026-00020",
      "1500.000"
    );

    // Create cheque & traite in portfolio
    const chqRes = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerAId,
        date_reglement: "2026-06-15",
        mode_reglement: "CHEQUE",
        montant_encaisse_tnd: "1500.000",
        reference_piece: "CHQ-10045",
        banque_emettrice: "STB",
        allocations: [{ facture_id: fac20.id, montant_impute_tnd: "1500.000" }]
      }
    });
    expect(chqRes.statusCode).toBe(201);
    const chq = chqRes.json();
    expect(chq.statut).toBe("EN_PORTEFEUILLE");

    const traiteRes = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerAId,
        date_reglement: "2026-06-15",
        mode_reglement: "EFFET_TRAITE",
        montant_encaisse_tnd: "500.000",
        reference_piece: "TR-100",
        banque_emettrice: "ATB",
        date_echeance_piece: "2026-07-15",
        allocations: []
      }
    });
    expect(traiteRes.statusCode).toBe(201);
    const traite = traiteRes.json();

    // AC-REM-03: Reject mixed cheque + traite
    const mixRes = await app.inject({
      method: "POST",
      url: "/api/treasury/remittances",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        compte_banque_id: bankAId,
        type_bordereau: "CHEQUE",
        date_remise: "2026-06-20",
        payment_ids: [chq.id, traite.id]
      }
    });
    expect(mixRes.statusCode).toBe(400);
    expect(mixRes.json().code).toBe("ERR-REM-TYPE-MISMATCH");

    // AC-REM-03: Reject EFFET_ESCOMPTE on cheque
    const escompteRes = await app.inject({
      method: "POST",
      url: "/api/treasury/remittances",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        compte_banque_id: bankAId,
        type_bordereau: "EFFET_ESCOMPTE",
        date_remise: "2026-06-20",
        payment_ids: [chq.id]
      }
    });
    expect(escompteRes.statusCode).toBe(400);
    expect(escompteRes.json().code).toBe("ERR-REM-ESCOMPTE-TRAITE-ONLY");

    // Create & submit cheque remittance
    const remDraft = await app.inject({
      method: "POST",
      url: "/api/treasury/remittances",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        compte_banque_id: bankAId,
        type_bordereau: "CHEQUE",
        date_remise: "2026-06-20",
        payment_ids: [chq.id]
      }
    });
    expect(remDraft.statusCode).toBe(201);
    const remId = remDraft.json().id;

    const remSub = await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${remId}/submit`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(remSub.statusCode).toBe(200);
    expect(remSub.json().statut).toBe("REMIS");
    expect(remSub.json().numero_bordereau).toMatch(/^BOR-2026-\d{5}$/);

    // PDF Guichet FR & AR
    const pdfFr = await app.inject({
      method: "GET",
      url: `/api/treasury/remittances/${remId}/pdf?lang=fr`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(pdfFr.statusCode).toBe(200);
    expect(pdfFr.headers["content-type"]).toContain("application/pdf");
    expect(pdfFr.rawPayload.subarray(0, 4).toString("utf-8")).toBe("%PDF");

    // Unit clear -> bank credited, encours freed, remittance auto-closed
    const clearRes = await app.inject({
      method: "POST",
      url: `/api/payments/${chq.id}/clear`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_encaissement: "2026-06-22", frais_bancaires_tnd: "0.000" }
    });
    expect(clearRes.statusCode).toBe(200);
    expect(clearRes.json().statut).toBe("ENCAISSE");

    const remAfter = await app.inject({
      method: "GET",
      url: `/api/treasury/remittances/${remId}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(remAfter.json().statut).toBe("CLOTURE");

    const bankAfter = await testPrisma.treasuryAccount.findUniqueOrThrow({ where: { id: bankAId } });
    expect(bankAfter.solde_courant_tnd.toFixed(3)).toBe("6500.000");

    const clientAfter = await testPrisma.customer.findUniqueOrThrow({ where: { id: customerAId } });
    expect(clientAfter.encours_consomme_tnd.toFixed(3)).toBe("0.000");
  });

  it("AC-REM-02: traite remittance revert-to-draft, partial clear-batch with bank fees, block revert after outcome, then auto-close", async () => {
    const tr1 = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: customerAId,
          date_reglement: "2026-06-15",
          mode_reglement: "EFFET_TRAITE",
          montant_encaisse_tnd: "1000.000",
          reference_piece: "TR-01",
          banque_emettrice: "BIAT",
          date_echeance_piece: "2026-06-28",
          allocations: []
        }
      })
    ).json();
    const tr2 = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: customerAId,
          date_reglement: "2026-06-15",
          mode_reglement: "EFFET_TRAITE",
          montant_encaisse_tnd: "2000.000",
          reference_piece: "TR-02",
          banque_emettrice: "BIAT",
          date_echeance_piece: "2026-06-30",
          allocations: []
        }
      })
    ).json();

    const rem = (
      await app.inject({
        method: "POST",
        url: "/api/treasury/remittances",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          compte_banque_id: bankAId,
          type_bordereau: "EFFET_ESCOMPTE",
          date_remise: "2026-06-25",
          payment_ids: [tr1.id, tr2.id]
        }
      })
    ).json();

    const sub1 = await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${rem.id}/submit`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(sub1.statusCode).toBe(200);
    const assignedNumber = sub1.json().numero_bordereau;

    // Revert to draft before any outcome
    const rev = await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${rem.id}/revert-to-draft`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(rev.statusCode).toBe(200);
    expect(rev.json().statut).toBe("BROUILLON");
    expect(rev.json().numero_bordereau).toBe(assignedNumber);

    // Re-submit & clear TR-01 with 15.000 bank fees
    await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${rem.id}/submit`,
      headers: headersFor(TENANT_A, USER_A)
    });

    const batch1 = await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${rem.id}/clear-batch`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        date_encaissement: "2026-06-28",
        payment_ids: [tr1.id],
        frais_bancaires_tnd: "15.000"
      }
    });
    expect(batch1.statusCode).toBe(200);
    expect(batch1.json().statut).toBe("REMIS");

    // Revert now blocked
    const revBlocked = await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${rem.id}/revert-to-draft`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(revBlocked.statusCode).toBe(409);
    expect(revBlocked.json().code).toBe("ERR-REM-CANNOT-REVERT-HAS-OUTCOME");

    // Clear remaining (TR-02) -> auto-close
    const batch2 = await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${rem.id}/clear-batch`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_encaissement: "2026-06-30" }
    });
    expect(batch2.statusCode).toBe(200);
    expect(batch2.json().statut).toBe("CLOTURE");
  });

  it("AC-IMP-01, AC-IMP-02, AC-IMP-03: SUIVI_PIECE bounce (net reliquat only), partial->total regularization, anti-double RS 400, and RS cancel", async () => {
    // Switch encours to A_LA_RECEPTION
    await app.inject({
      method: "PATCH",
      url: `/api/referentials/parameters/${paramEncoursId}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { valeur_string: "A_LA_RECEPTION" }
    });
    await testPrisma.customer.update({
      where: { id: customerAId },
      data: { encours_consomme_tnd: "1000.000" }
    });

    const fac30 = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      customerAId,
      sectorAId,
      paymentTermAId,
      "FAC-2026-00030",
      "1000.000"
    );

    const chq300 = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: customerAId,
          date_reglement: "2026-06-10",
          mode_reglement: "CHEQUE",
          montant_encaisse_tnd: "990.000",
          reference_piece: "CHQ-300",
          banque_emettrice: "BNA",
          withholding_tax: {
            taux_rs_pct: "1.00",
            assiette_type: "TTC",
            montant_assiette_tnd: "1000.000"
          },
          allocations: [{ facture_id: fac30.id, montant_impute_tnd: "1000.000" }]
        }
      })
    ).json();

    // Bounce CHQ-300 in SUIVI_PIECE mode
    const bounceRes = await app.inject({
      method: "POST",
      url: `/api/payments/${chq300.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        date_rejet: "2026-06-25",
        motif_rejet: "Provision insuffisante",
        frais_rejet_tnd: "25.000"
      }
    });
    expect(bounceRes.statusCode).toBe(200);
    const bounced = bounceRes.json();
    expect(bounced.statut).toBe("IMPAYE");
    expect(bounced.politique_impaye_appliquee).toBe("SUIVI_PIECE");
    expect(bounced.reliquat_impaye_tnd).toBe("990.000"); // strictly net, never 1000.000
    expect(bounced.nb_rejets).toBe(1);

    // Invoice stays intact (REGLEE_TOTALEMENT)
    const fac30After = await testPrisma.salesInvoice.findUniqueOrThrow({ where: { id: fac30.id } });
    expect(fac30After.statut_reglement).toBe("REGLEE_TOTALEMENT");
    expect(fac30After.reliquat_tnd.toFixed(3)).toBe("0.000");

    // AC-IMP-03: Reject RS on regularization (ERR-REG-RS-FORBIDDEN-ON-BOUNCED)
    const badReg = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerAId,
        date_reglement: "2026-06-26",
        mode_reglement: "ESPECES",
        compte_tresorerie_id: cashAId,
        montant_encaisse_tnd: "396.000",
        withholding_tax: {
          taux_rs_pct: "1.00",
          assiette_type: "TTC",
          montant_assiette_tnd: "400.000"
        },
        regularizations: [{ reglement_impaye_id: chq300.id, montant_impute_tnd: "400.000" }]
      }
    });
    expect(badReg.statusCode).toBe(400);
    expect(badReg.json().code).toBe("ERR-REG-RS-FORBIDDEN-ON-BOUNCED");

    // AC-IMP-03: Manual cancel RS EN_ATTENTE on bounced piece (SUIVI_PIECE)
    const cancelRsRes = await app.inject({
      method: "POST",
      url: `/api/payments/${chq300.id}/withholding-tax/cancel`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif: "Client en contentieux judiciaire" }
    });
    expect(cancelRsRes.statusCode).toBe(200);
    expect(cancelRsRes.json().withholding_tax.statut_certificat).toBe("ANNULE");

    // AC-IMP-02: Partial regularization (400.000) -> still IMPAYE (reliquat 590.000)
    const reg1 = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerAId,
        date_reglement: "2026-06-26",
        mode_reglement: "ESPECES",
        compte_tresorerie_id: cashAId,
        montant_encaisse_tnd: "400.000",
        regularizations: [{ reglement_impaye_id: chq300.id, montant_impute_tnd: "400.000" }]
      }
    });
    expect(reg1.statusCode).toBe(201);

    // Representation blocked after partial regularization
    const repBlocked = await app.inject({
      method: "POST",
      url: "/api/treasury/remittances",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        compte_banque_id: bankAId,
        type_bordereau: "CHEQUE",
        date_remise: "2026-06-27",
        payment_ids: [chq300.id]
      }
    });
    expect(repBlocked.statusCode).toBe(409);
    expect(repBlocked.json().code).toBe("ERR-PAY-REPRESENTATION-NOT-ELIGIBLE");

    // Complete regularization (590.000) -> REGULARISE
    const reg2 = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerAId,
        date_reglement: "2026-06-27",
        mode_reglement: "VIREMENT",
        compte_tresorerie_id: bankAId,
        reference_piece: "VIR-SOLDE-300",
        montant_encaisse_tnd: "590.000",
        regularizations: [{ reglement_impaye_id: chq300.id, montant_impute_tnd: "590.000" }]
      }
    });
    expect(reg2.statusCode).toBe(201);

    const chq300Final = (
      await app.inject({
        method: "GET",
        url: `/api/payments/${chq300.id}`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();
    expect(chq300Final.statut).toBe("REGULARISE");
    expect(chq300Final.reliquat_impaye_tnd).toBe("0.000");
  });

  it("AC-IMP-04: representation flow (IMPAYE -> 2nd remittance -> 2nd bounce -> 3rd remittance -> ENCAISSE) preserves 1st remittance history", async () => {
    const chq400 = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: customerAId,
          date_reglement: "2026-06-15",
          mode_reglement: "CHEQUE",
          montant_encaisse_tnd: "1200.000",
          reference_piece: "CHQ-400",
          banque_emettrice: "BH",
          allocations: []
        }
      })
    ).json();

    // 1st remittance -> submit -> bounce
    const rem1 = (
      await app.inject({
        method: "POST",
        url: "/api/treasury/remittances",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          compte_banque_id: bankAId,
          type_bordereau: "CHEQUE",
          date_remise: "2026-06-16",
          payment_ids: [chq400.id]
        }
      })
    ).json();
    await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${rem1.id}/submit`,
      headers: headersFor(TENANT_A, USER_A)
    });
    await app.inject({
      method: "POST",
      url: `/api/payments/${chq400.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_rejet: "2026-06-18", motif_rejet: "1er rejet provision" }
    });

    // 2nd remittance (representation) -> submit -> 2nd bounce
    const rem2 = (
      await app.inject({
        method: "POST",
        url: "/api/treasury/remittances",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          compte_banque_id: bankAId,
          type_bordereau: "CHEQUE",
          date_remise: "2026-06-20",
          payment_ids: [chq400.id]
        }
      })
    ).json();
    const sub2 = await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${rem2.id}/submit`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(sub2.statusCode).toBe(200);
    expect(
      publisher.events.some((e) => e.event_type === "commercial.payment.represented")
    ).toBe(true);

    const bounce2 = await app.inject({
      method: "POST",
      url: `/api/payments/${chq400.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_rejet: "2026-06-22", motif_rejet: "2e rejet provision" }
    });
    expect(bounce2.statusCode).toBe(200);
    expect(bounce2.json().nb_rejets).toBe(2);

    // 3rd remittance -> clear
    const rem3 = (
      await app.inject({
        method: "POST",
        url: "/api/treasury/remittances",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          compte_banque_id: bankAId,
          type_bordereau: "CHEQUE",
          date_remise: "2026-07-01",
          payment_ids: [chq400.id]
        }
      })
    ).json();
    await app.inject({
      method: "POST",
      url: `/api/treasury/remittances/${rem3.id}/submit`,
      headers: headersFor(TENANT_A, USER_A)
    });
    const clear3 = await app.inject({
      method: "POST",
      url: `/api/payments/${chq400.id}/clear`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_encaissement: "2026-07-05" }
    });
    expect(clear3.statusCode).toBe(200);
    expect(clear3.json().statut).toBe("ENCAISSE");
    expect(clear3.json().reliquat_impaye_tnd).toBe("0.000");

    // 1st remittance history untouched
    const rem1Check = (
      await app.inject({
        method: "GET",
        url: `/api/treasury/remittances/${rem1.id}`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();
    expect(rem1Check.statut).toBe("CLOTURE");
    expect(rem1Check.lignes[0].statut_ligne).toBe("IMPAYE");
  });

  it("AC-IMP-05 & AC-IMP-06: REOUVERTURE_FACTURE (RS EN_ATTENTE vs RS RECU), policy snapshot immutability, open receivable invariant & cross-tenant isolation", async () => {
    // Keep one SUIVI_PIECE bounced piece CHQ-SNAP (800.000) before switching policy
    const chqSnap = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: customerAId,
          date_reglement: "2026-06-10",
          mode_reglement: "CHEQUE",
          montant_encaisse_tnd: "800.000",
          reference_piece: "CHQ-SNAP",
          banque_emettrice: "STB",
          allocations: []
        }
      })
    ).json();
    await app.inject({
      method: "POST",
      url: `/api/payments/${chqSnap.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_rejet: "2026-06-12", motif_rejet: "Rejet snapshot" }
    });

    // Switch tenant policy to REOUVERTURE_FACTURE
    const switchRes = await app.inject({
      method: "PATCH",
      url: `/api/referentials/parameters/${paramPolicyId}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { valeur_string: "REOUVERTURE_FACTURE" }
    });
    expect(switchRes.statusCode).toBe(200);

    // Sous-cas A: RS EN_ATTENTE -> auto-cancelled + full reopen (1000.000)
    const fac41 = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      customerAId,
      sectorAId,
      paymentTermAId,
      "FAC-2026-00041",
      "1000.000"
    );
    const chq41 = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: customerAId,
          date_reglement: "2026-06-15",
          mode_reglement: "CHEQUE",
          montant_encaisse_tnd: "990.000",
          reference_piece: "CHQ-41",
          banque_emettrice: "BIAT",
          withholding_tax: {
            taux_rs_pct: "1.00",
            assiette_type: "TTC",
            montant_assiette_tnd: "1000.000"
          },
          allocations: [{ facture_id: fac41.id, montant_impute_tnd: "1000.000" }]
        }
      })
    ).json();

    const bounce41 = await app.inject({
      method: "POST",
      url: `/api/payments/${chq41.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_rejet: "2026-06-20", motif_rejet: "Rejet RS en attente" }
    });
    expect(bounce41.statusCode).toBe(200);
    expect(bounce41.json().politique_impaye_appliquee).toBe("REOUVERTURE_FACTURE");
    expect(bounce41.json().reliquat_impaye_tnd).toBe("0.000");
    expect(bounce41.json().withholding_tax.statut_certificat).toBe("ANNULE");

    const fac41After = await testPrisma.salesInvoice.findUniqueOrThrow({ where: { id: fac41.id } });
    expect(fac41After.reliquat_tnd.toFixed(3)).toBe("1000.000");
    expect(fac41After.statut_reglement).toBe("NON_REGLEE");

    // Sous-cas B: RS RECU -> RS kept active + net reopen only (990.000)
    const fac42 = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      customerAId,
      sectorAId,
      paymentTermAId,
      "FAC-2026-00042",
      "1000.000"
    );
    const chq42 = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: customerAId,
          date_reglement: "2026-06-15",
          mode_reglement: "CHEQUE",
          montant_encaisse_tnd: "990.000",
          reference_piece: "CHQ-42",
          banque_emettrice: "BIAT",
          withholding_tax: {
            taux_rs_pct: "1.00",
            assiette_type: "TTC",
            montant_assiette_tnd: "1000.000",
            numero_certificat_rs: "CERT-42",
            date_certificat_rs: "2026-06-15"
          },
          allocations: [{ facture_id: fac42.id, montant_impute_tnd: "1000.000" }]
        }
      })
    ).json();

    const bounce42 = await app.inject({
      method: "POST",
      url: `/api/payments/${chq42.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_rejet: "2026-06-20", motif_rejet: "Rejet RS deja recu" }
    });
    expect(bounce42.statusCode).toBe(200);
    expect(bounce42.json().withholding_tax.statut_certificat).toBe("RECU");

    const fac42After = await testPrisma.salesInvoice.findUniqueOrThrow({ where: { id: fac42.id } });
    expect(fac42After.montant_regle_tnd.toFixed(3)).toBe("10.000");
    expect(fac42After.reliquat_tnd.toFixed(3)).toBe("990.000");
    expect(fac42After.statut_reglement).toBe("REGLEE_PARTIELLEMENT");

    // Invariant check via unpaid-invoices summary:
    // FAC-41 (1000.000) + FAC-42 (990.000) + CHQ-SNAP (800.000) = 2790.000
    const summaryRes = await app.inject({
      method: "GET",
      url: `/api/payments/customers/${customerAId}/unpaid-invoices`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(summaryRes.statusCode).toBe(200);
    const summary = summaryRes.json();
    expect(summary.total_unpaid_tnd).toBe("1990.000");
    expect(summary.total_bounced_reliquat_tnd).toBe("800.000");
    expect(summary.total_open_receivable_tnd).toBe("2790.000");
    const fac42Summary = summary.invoices.find((i: { id: string }) => i.id === fac42.id);
    expect(fac42Summary.has_retained_withholding_tax).toBe(true);

    // Cross-tenant isolation (Tenant B cannot access Tenant A resources)
    const crossBounce = await app.inject({
      method: "POST",
      url: `/api/payments/${chqSnap.id}/bounce`,
      headers: headersFor(TENANT_B, USER_B),
      payload: { date_rejet: "2026-06-25", motif_rejet: "Cross tenant attempt" }
    });
    expect(crossBounce.statusCode).toBe(404);
  });

  it("5) RS calculation base consistency: invoice 1000.000 (1% RS), mixed invoice + bounced piece, and manual RS override (9.990)", async () => {
    // Ensure SUIVI_PIECE policy so bounced check has reliquat_impaye_tnd
    await testPrisma.generalParameter.update({
      where: { id: paramPolicyId },
      data: { valeur_string: "SUIVI_PIECE" }
    });

    // Case 1: Invoice 1 000.000 TND + RS 1% -> Encaissé 990.000 + RS 10.000 = 1 000.000 (reliquat 0.000)
    const facRs1 = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      customerAId,
      sectorAId,
      paymentTermAId,
      "FAC-2026-00051",
      "1000.000"
    );

    const payRs1Res = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerAId,
        date_reglement: "2026-07-01",
        mode_reglement: "CHEQUE",
        montant_encaisse_tnd: "990.000",
        reference_piece: "CHQ-RS-51",
        banque_emettrice: "BIAT",
        withholding_tax: {
          taux_rs_pct: "1.00",
          assiette_type: "TTC",
          montant_assiette_tnd: "1000.000",
          montant_rs_tnd: "10.000"
        },
        allocations: [{ facture_id: facRs1.id, montant_impute_tnd: "1000.000" }]
      }
    });
    expect(payRs1Res.statusCode).toBe(201);
    const payRs1 = payRs1Res.json();
    expect(payRs1.montant_encaisse_tnd).toBe("990.000");
    expect(payRs1.montant_rs_tnd).toBe("10.000");
    expect(payRs1.montant_total_tnd).toBe("1000.000");
    expect(payRs1.montant_lettre_tnd).toBe("1000.000");
    expect(payRs1.solde_non_lettre_tnd).toBe("0.000");

    const facRs1After = await testPrisma.salesInvoice.findUniqueOrThrow({ where: { id: facRs1.id } });
    expect(facRs1After.reliquat_tnd.toFixed(3)).toBe("0.000");
    expect(facRs1After.statut_reglement).toBe("REGLEE_TOTALEMENT");

    // Case 2: Mixed Invoice 1 000.000 + Bounced piece 500.000 + RS 1% -> RS 10.000, Encaissé 1 490.000
    const facForBounce = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      customerAId,
      sectorAId,
      paymentTermAId,
      "FAC-2026-00052",
      "500.000"
    );
    const chqToBounce = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: customerAId,
          date_reglement: "2026-07-02",
          mode_reglement: "CHEQUE",
          montant_encaisse_tnd: "500.000",
          reference_piece: "CHQ-BOUNCE-52",
          banque_emettrice: "ATB",
          allocations: [{ facture_id: facForBounce.id, montant_impute_tnd: "500.000" }]
        }
      })
    ).json();

    const bounce52Res = await app.inject({
      method: "POST",
      url: `/api/payments/${chqToBounce.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_rejet: "2026-07-03", motif_rejet: "Provision insuffisante test mixte" }
    });
    expect(bounce52Res.statusCode).toBe(200);
    expect(bounce52Res.json().reliquat_impaye_tnd).toBe("500.000");

    const facMixed = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      customerAId,
      sectorAId,
      paymentTermAId,
      "FAC-2026-00053",
      "1000.000"
    );

    const mixedPayRes = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerAId,
        date_reglement: "2026-07-04",
        mode_reglement: "VIREMENT",
        compte_tresorerie_id: bankAId,
        reference_piece: "VIR-MIX-53",
        montant_encaisse_tnd: "1490.000",
        withholding_tax: {
          taux_rs_pct: "1.00",
          assiette_type: "TTC",
          montant_assiette_tnd: "1000.000",
          montant_rs_tnd: "10.000"
        },
        allocations: [{ facture_id: facMixed.id, montant_impute_tnd: "1000.000" }],
        regularizations: [{ reglement_impaye_id: chqToBounce.id, montant_impute_tnd: "500.000" }]
      }
    });
    expect(mixedPayRes.statusCode).toBe(201);
    const mixedPay = mixedPayRes.json();
    expect(mixedPay.montant_encaisse_tnd).toBe("1490.000");
    expect(mixedPay.montant_rs_tnd).toBe("10.000");
    expect(mixedPay.montant_total_tnd).toBe("1500.000");
    expect(mixedPay.montant_lettre_tnd).toBe("1500.000");
    expect(mixedPay.solde_non_lettre_tnd).toBe("0.000");

    const facMixedAfter = await testPrisma.salesInvoice.findUniqueOrThrow({ where: { id: facMixed.id } });
    expect(facMixedAfter.reliquat_tnd.toFixed(3)).toBe("0.000");
    expect(facMixedAfter.statut_reglement).toBe("REGLEE_TOTALEMENT");

    const bouncedAfter = await testPrisma.customerPayment.findUniqueOrThrow({
      where: { id: chqToBounce.id }
    });
    expect(bouncedAfter.reliquat_impaye_tnd.toFixed(3)).toBe("0.000");
    expect(bouncedAfter.statut).toBe("REGULARISE");

    // Case 3: Manual RS override (9.990 TND excluding 1.000 TND stamp duty) + Encaissé 990.010 TND
    const facManualRs = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      customerAId,
      sectorAId,
      paymentTermAId,
      "FAC-2026-00054",
      "1000.000"
    );

    const manualRsRes = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerAId,
        date_reglement: "2026-07-05",
        mode_reglement: "VIREMENT",
        compte_tresorerie_id: bankAId,
        reference_piece: "VIR-RS-MANUAL-54",
        montant_encaisse_tnd: "990.010",
        withholding_tax: {
          taux_rs_pct: "1.00",
          assiette_type: "TTC",
          montant_assiette_tnd: "1000.000",
          montant_rs_tnd: "9.990"
        },
        allocations: [{ facture_id: facManualRs.id, montant_impute_tnd: "1000.000" }]
      }
    });
    expect(manualRsRes.statusCode).toBe(201);
    const manualRsPay = manualRsRes.json();
    expect(manualRsPay.montant_encaisse_tnd).toBe("990.010");
    expect(manualRsPay.montant_rs_tnd).toBe("9.990");
    expect(manualRsPay.montant_total_tnd).toBe("1000.000");
    expect(manualRsPay.solde_non_lettre_tnd).toBe("0.000");

    const facManualAfter = await testPrisma.salesInvoice.findUniqueOrThrow({
      where: { id: facManualRs.id }
    });
    expect(facManualAfter.reliquat_tnd.toFixed(3)).toBe("0.000");
    expect(facManualAfter.statut_reglement).toBe("REGLEE_TOTALEMENT");
  });
});
