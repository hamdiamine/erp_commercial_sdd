import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PrismaClient } from "./generated/prisma/index.js";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import {
  computeCustomerReceivablesAndAging,
  decimalToMillimes
} from "./lib/customer-receivables.js";
import { PrismaClient360Repository } from "./modules/client-360/client-360.repository.js";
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

function headersFor(
  tenantId: string,
  userId: string,
  permissions?: string[]
): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID(),
    ...(permissions ? { "x-user-permissions": permissions.join(",") } : {})
  };
}

function daysOffsetIso(offsetDays: number): string {
  const dt = new Date();
  dt.setUTCHours(0, 0, 0, 0);
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  return dt.toISOString().slice(0, 10);
}

describe("Client 360° — Dashboard KPIs, Aging Balance, Account Statement & Multi-Tenant Isolation", () => {
  let testPrisma: PrismaClient;
  let app: FastifyInstance;
  let publisher: InMemoryCommercialEventPublisher;

  let sectorAId: string;
  let categoryAId: string;
  let paymentTermAId: string;
  let cashAId: string;
  let reasonAId: string;
  let paramPolicyId: string;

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
    const paymentTerm = await testPrisma.paymentTerm.create({
      data: {
        tenant_id: tenantId,
        code: "NET30",
        libelle_fr: "Net 30 jours",
        mode_reglement: "CHEQUE",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 30,
        nb_echeances: 1,
        tranches_json: [{ ordre: 1, pourcentage: 100, nb_jours: 30 }],
        created_by: userId,
        updated_by: userId
      }
    });
    const reason = await testPrisma.reasonAction.create({
      data: {
        tenant_id: tenantId,
        code: "AVOIR_COMM",
        categorie_usage: "MOTIF_RECLAMATION",
        libelle_fr: "Remise commerciale",
        created_by: userId,
        updated_by: userId
      }
    });
    const bank = await testPrisma.treasuryAccount.create({
      data: {
        tenant_id: tenantId,
        code: "BNK-BIAT",
        libelle_fr: "BIAT Principale",
        type_compte: "BANQUE",
        banque_nom: "BIAT",
        solde_initial_tnd: "10000.000",
        solde_courant_tnd: "10000.000",
        created_by: userId,
        updated_by: userId
      }
    });
    const cash = await testPrisma.treasuryAccount.create({
      data: {
        tenant_id: tenantId,
        code: "CSH-01",
        libelle_fr: "Caisse Principale",
        type_compte: "CAISSE",
        solde_initial_tnd: "1000.000",
        solde_courant_tnd: "1000.000",
        created_by: userId,
        updated_by: userId
      }
    });
    const policyParam = await testPrisma.generalParameter.create({
      data: {
        tenant_id: tenantId,
        code: "POLITIQUE_TRAITEMENT_IMPAYE",
        libelle_fr: "Politique traitement impayé",
        type_valeur: "STRING",
        valeur_string: "SUIVI_PIECE",
        created_by: userId,
        updated_by: userId
      }
    });
    await testPrisma.generalParameter.create({
      data: {
        tenant_id: tenantId,
        code: "ENCOURS_LIBERATION_CHEQUE_TRAITE",
        libelle_fr: "Libération encours chèque/traite",
        type_valeur: "STRING",
        valeur_string: "A_L_ENCAISSEMENT",
        created_by: userId,
        updated_by: userId
      }
    });

    return { sector, category, paymentTerm, reason, bank, cash, policyParam };
  }

  async function createCustomer(
    tenantId: string,
    userId: string,
    code: string,
    opts: {
      plafond?: string;
      encoursConsomme?: string;
      statut?: "ACTIF" | "INACTIF" | "BLOQUE_RECOUVREMENT" | "CONTENTIEUX";
    } = {}
  ) {
    return testPrisma.customer.create({
      data: {
        tenant_id: tenantId,
        code_client: code,
        raison_sociale: `Société ${code}`,
        matricule_fiscal: `MF-${code}`,
        email_facturation: `${code.toLowerCase()}@example.tn`,
        telephone: "71000000",
        adresse: "Tunis",
        categorie_client_id: categoryAId,
        niveau_risque: "SOLVABLE",
        secteur_zone_id: sectorAId,
        commercial_user_id: userId,
        modalite_paiement_id: paymentTermAId,
        encours_autorise_tnd: opts.plafond ?? "10000.000",
        encours_consomme_tnd: opts.encoursConsomme ?? "0.000",
        statut: opts.statut ?? "ACTIF",
        created_by: userId,
        updated_by: userId
      }
    });
  }

  async function createValidatedInvoice(
    tenantId: string,
    userId: string,
    clientId: string,
    ref: string,
    amountTnd: string,
    dateFactureIso: string,
    dateEcheanceIso: string
  ) {
    return testPrisma.salesInvoice.create({
      data: {
        tenant_id: tenantId,
        reference_facture: ref,
        has_legal_number: true,
        exercice_comptable: Number(dateFactureIso.slice(0, 4)),
        client_id: clientId,
        secteur_zone_id: sectorAId,
        modalite_paiement_id: paymentTermAId,
        date_facture: new Date(`${dateFactureIso}T00:00:00.000Z`),
        date_echeance: new Date(`${dateEcheanceIso}T00:00:00.000Z`),
        montant_brut_ht: amountTnd,
        montant_ht: amountTnd,
        montant_ttc: amountTnd,
        net_a_payer_ttc: amountTnd,
        reliquat_tnd: amountTnd,
        client_snapshot_json: { raison_sociale: "Client Test" },
        statut_facture: "VALIDEE",
        statut_reglement: "NON_REGLEE",
        validated_by: userId,
        validated_at: new Date(),
        created_by: userId,
        updated_by: userId
      }
    });
  }

  async function setPolicy(policy: "SUIVI_PIECE" | "REOUVERTURE_FACTURE") {
    await testPrisma.generalParameter.update({
      where: { id: paramPolicyId },
      data: { valeur_string: policy }
    });
  }

  beforeAll(async () => {
    testPrisma = new PrismaClient({
      datasources: { db: { url: DB_URL } }
    });
    publisher = new InMemoryCommercialEventPublisher();

    app = buildApp({
      eventPublisher: publisher,
      client360Repository: new PrismaClient360Repository(testPrisma),
      paymentsRepository: new PrismaPaymentsRepository(testPrisma),
      systemParametersRepository: new PrismaSystemParametersRepository(testPrisma),
      treasuryAccountsRepository: new PrismaTreasuryAccountsRepository(testPrisma),
      treasuryRemittancesRepository: new PrismaTreasuryRemittancesRepository(testPrisma)
    });
    await app.ready();

    const baseA = await seedTenantBase(TENANT_A, USER_A);
    sectorAId = baseA.sector.id;
    categoryAId = baseA.category.id;
    paymentTermAId = baseA.paymentTerm.id;
    reasonAId = baseA.reason.id;
    cashAId = baseA.cash.id;
    paramPolicyId = baseA.policyParam.id;
  });

  afterAll(async () => {
    await app.close();
    for (const tid of [TENANT_A, TENANT_B]) {
      await testPrisma.paymentRegularization.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.bankRemittanceLine.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.bankRemittance.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.treasuryMovement.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.paymentAllocation.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.withholdingTax.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.customerPayment.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.creditNoteInvoiceLink.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.salesCreditNoteLine.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.salesCreditNote.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.invoiceDeliveryNoteLink.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.deliveryNote.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.paymentSchedule.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.salesInvoiceLine.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.salesInvoice.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.salesOrder.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.salesQuote.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.articleService.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.articleSubFamily.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.articleFamily.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.vatRate.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.customer.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.treasuryAccount.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.customerCategory.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.paymentTerm.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.reasonAction.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.sectorZone.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.vocabulary.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.vocabularyType.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.generalParameter.deleteMany({ where: { tenant_id: tid } });
      await testPrisma.documentSequence.deleteMany({ where: { tenant_id: tid } });
    }
    await testPrisma.$disconnect();
  });

  it("1. Invariant de créance ouverte (SUIVI_PIECE) : sépare strictement portefeuille en cours, RS en attente et créance ouverte sans double comptage", async () => {
    await setPolicy("SUIVI_PIECE");
    const client = await createCustomer(TENANT_A, USER_A, "C360-SUIVI", { plafond: "10000.000" });
    const today = daysOffsetIso(0);
    const future = daysOffsetIso(20);

    // 1) Facture ouverte 1 000.000
    await createValidatedInvoice(TENANT_A, USER_A, client.id, "FAC-360-S1", "1000.000", today, future);
    // 2) Facture 2 000.000 réglée par chèque EN_PORTEFEUILLE
    const inv2 = await createValidatedInvoice(TENANT_A, USER_A, client.id, "FAC-360-S2", "2000.000", today, future);
    // 3) Facture 1 000.000 réglée par chèque 990.000 + RS 10.000 (EN_ATTENTE) puis rejetée IMPAYE
    const inv3 = await createValidatedInvoice(TENANT_A, USER_A, client.id, "FAC-360-S3", "1000.000", today, future);

    // Chèque 2 000.000 EN_PORTEFEUILLE
    const p2Res = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: client.id,
        date_reglement: today,
        mode_reglement: "CHEQUE",
        montant_encaisse_tnd: "2000.000",
        reference_piece: "CHQ-PORT-01",
        banque_emettrice: "BIAT",
        date_echeance_piece: future,
        allocations: [{ facture_id: inv2.id, montant_impute_tnd: "2000.000" }]
      }
    });
    expect(p2Res.statusCode).toBe(201);

    // Chèque 990.000 + RS 10.000 EN_ATTENTE -> puis bounce SUIVI_PIECE
    const p3Res = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: client.id,
        date_reglement: today,
        mode_reglement: "CHEQUE",
        montant_encaisse_tnd: "990.000",
        reference_piece: "CHQ-IMP-01",
        banque_emettrice: "STB",
        date_echeance_piece: today,
        withholding_tax: {
          taux_rs_pct: "1.00",
          assiette_type: "TTC",
          montant_assiette_tnd: "1000.000",
          montant_rs_tnd: "10.000"
        },
        allocations: [{ facture_id: inv3.id, montant_impute_tnd: "1000.000" }]
      }
    });
    expect(p3Res.statusCode).toBe(201);
    const p3 = p3Res.json();

    const bounceRes = await app.inject({
      method: "POST",
      url: `/api/payments/${p3.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif_rejet: "Provision insuffisante test",
        date_rejet: daysOffsetIso(-5),
        frais_rejet_tnd: "0.000",
        debiter_frais_bancaires: false
      }
    });
    expect(bounceRes.statusCode).toBe(200);

    const dashRes = await app.inject({
      method: "GET",
      url: `/api/clients/${client.id}/dashboard`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(dashRes.statusCode).toBe(200);
    const dash = dashRes.json();

    expect(dash.kpis.creanceOuverteTnd).toBe("1990.000");
    expect(dash.kpis.portefeuilleEnCoursTnd).toBe("2000.000");
    expect(dash.kpis.nbPiecesPortefeuille).toBe(1);
    expect(dash.kpis.rsEnAttenteTnd).toBe("10.000");
    expect(dash.kpis.nbCertificatsRsEnAttente).toBe(1);
    expect(dash.kpis.dontImpayesTnd).toBe("990.000");
    expect(dash.profil.statutRisque).toBe("IMPAYES_ACTIFS");
    expect(dash.balanceAgee.totalTnd).toBe("1990.000");
  });

  it("2. Invariant en REOUVERTURE_FACTURE : RS EN_ATTENTE annulée (exclue) vs RS RECU conservée", async () => {
    await setPolicy("REOUVERTURE_FACTURE");
    const client = await createCustomer(TENANT_A, USER_A, "C360-REOUV");
    const today = daysOffsetIso(0);
    const future = daysOffsetIso(15);

    // Case A: RS EN_ATTENTE -> auto ANNULE on bounce, invoice reopened to 1000.000
    const invA = await createValidatedInvoice(TENANT_A, USER_A, client.id, "FAC-360-RA", "1000.000", today, future);
    const pA = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: client.id,
          date_reglement: today,
          mode_reglement: "CHEQUE",
          montant_encaisse_tnd: "990.000",
          reference_piece: "CHQ-RA",
          banque_emettrice: "BIAT",
          date_echeance_piece: today,
          withholding_tax: {
            taux_rs_pct: "1.00",
            assiette_type: "TTC",
            montant_assiette_tnd: "1000.000",
            montant_rs_tnd: "10.000"
          },
          allocations: [{ facture_id: invA.id, montant_impute_tnd: "1000.000" }]
        }
      })
    ).json();

    await app.inject({
      method: "POST",
      url: `/api/payments/${pA.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif_rejet: "Rejet sans RS reçue",
        date_rejet: today,
        frais_rejet_tnd: "0.000",
        debiter_frais_bancaires: false
      }
    });

    // Case B: RS RECU -> kept active on bounce, invoice reopened to 990.000 only
    const invB = await createValidatedInvoice(TENANT_A, USER_A, client.id, "FAC-360-RB", "1000.000", today, future);
    const pB = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: client.id,
          date_reglement: today,
          mode_reglement: "CHEQUE",
          montant_encaisse_tnd: "990.000",
          reference_piece: "CHQ-RB",
          banque_emettrice: "BIAT",
          date_echeance_piece: today,
          withholding_tax: {
            taux_rs_pct: "1.00",
            assiette_type: "TTC",
            montant_assiette_tnd: "1000.000",
            montant_rs_tnd: "10.000",
            numero_certificat_rs: "CERT-RS-001",
            date_certificat_rs: today
          },
          allocations: [{ facture_id: invB.id, montant_impute_tnd: "1000.000" }]
        }
      })
    ).json();

    await app.inject({
      method: "POST",
      url: `/api/payments/${pB.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif_rejet: "Rejet avec RS reçue",
        date_rejet: today,
        frais_rejet_tnd: "0.000",
        debiter_frais_bancaires: false
      }
    });

    const dash = (
      await app.inject({
        method: "GET",
        url: `/api/clients/${client.id}/dashboard`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();

    // 1000.000 (invA) + 990.000 (invB) = 1990.000; RS EN_ATTENTE was cancelled so rsEnAttenteTnd === 0.000
    expect(dash.kpis.creanceOuverteTnd).toBe("1990.000");
    expect(dash.kpis.rsEnAttenteTnd).toBe("0.000");
    expect(dash.kpis.nbCertificatsRsEnAttente).toBe(0);

    // Statement reconciliation in REOUVERTURE_FACTURE (both RS ANNULE & RS RECU)
    const stmt = (
      await app.inject({
        method: "GET",
        url: `/api/clients/${client.id}/statement`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();
    expect(stmt.soldeFinalTnd).toBe("1990.000");
    expect(stmt.creanceOuverteActuelleTnd).toBe("1990.000");
    expect(stmt.isReconciled).toBe(true);
  });

  it("3. Balance âgée 5 tranches : répartit exactement nonEchu, j0_30, j31_60, j61_90, plus90 et SUM === creanceOuverteTnd", async () => {
    const refDate = "2026-06-15";
    const result = computeCustomerReceivablesAndAging(
      [
        { id: "i1", dateFacture: "2026-06-01", dateEcheance: "2026-06-30", reliquatMillimes: 100_000n }, // nonEchu (-15j)
        { id: "i2", dateFacture: "2026-05-01", dateEcheance: "2026-06-01", reliquatMillimes: 200_000n }, // j0_30 (14j)
        { id: "i3", dateFacture: "2026-04-01", dateEcheance: "2026-05-01", reliquatMillimes: 300_000n }, // j31_60 (45j)
        { id: "i4", dateFacture: "2026-03-01", dateEcheance: "2026-04-01", reliquatMillimes: 400_000n }, // j61_90 (75j)
        { id: "i5", dateFacture: "2026-01-01", dateEcheance: "2026-02-01", reliquatMillimes: 500_000n }  // plus90 (134j)
      ],
      [
        {
          id: "b1",
          dateReglement: "2026-05-01",
          dateEcheancePiece: "2026-05-10",
          dateRejet: "2026-05-20", // 26j => j0_30
          reliquatImpayeMillimes: 50_000n
        }
      ],
      refDate
    );

    expect(result.nonEchuTnd).toBe("100.000");
    expect(result.j0_30Tnd).toBe("250.000");
    expect(result.j31_60Tnd).toBe("300.000");
    expect(result.j61_90Tnd).toBe("400.000");
    expect(result.plus90Tnd).toBe("500.000");
    expect(result.tranches.j0_30.count).toBe(2);

    const sumBuckets =
      decimalToMillimes(result.nonEchuTnd) +
      decimalToMillimes(result.j0_30Tnd) +
      decimalToMillimes(result.j31_60Tnd) +
      decimalToMillimes(result.j61_90Tnd) +
      decimalToMillimes(result.plus90Tnd);
    expect(sumBuckets).toBe(result.creanceOuverteMillimes);
    expect(result.creanceOuverteTnd).toBe("1550.000");
    expect(result.echuEnRetardTnd).toBe("1450.000");
  });

  it("4. Relevé de compte (statement) : Facture -> Avoir -> Règlement -> Impayé (SUIVI_PIECE) -> Régularisation partielle, soldeInitial avec dateFrom, zéro double comptage", async () => {
    await setPolicy("SUIVI_PIECE");
    const client = await createCustomer(TENANT_A, USER_A, "C360-STMT");

    // 1) Facture 1 (2026-01-10) : 1 000.000
    const inv1 = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      client.id,
      "FAC-STMT-01",
      "1000.000",
      "2026-01-10",
      "2026-02-10"
    );

    // 2) Avoir partiel (2026-01-20) : 200.000 imputé sur inv1 -> reliquat inv1 = 800.000
    const cn = await testPrisma.salesCreditNote.create({
      data: {
        tenant_id: TENANT_A,
        reference_avoir: "AV-STMT-01",
        has_legal_number: true,
        exercice_comptable: 2026,
        client_id: client.id,
        type_avoir: "PARTIAL",
        nature_avoir: "FINANCIER",
        date_avoir: new Date("2026-01-20T00:00:00.000Z"),
        motif_id: reasonAId,
        montant_ht: "200.000",
        montant_ttc: "200.000",
        client_snapshot_json: { raison_sociale: "Client Stmt" },
        statut: "VALIDEE",
        validated_by: USER_A,
        validated_at: new Date(),
        created_by: USER_A,
        updated_by: USER_A
      }
    });
    await testPrisma.creditNoteInvoiceLink.create({
      data: {
        tenant_id: TENANT_A,
        avoir_id: cn.id,
        facture_id: inv1.id,
        montant_impute_tnd: "200.000"
      }
    });
    await testPrisma.salesInvoice.update({
      where: { id: inv1.id },
      data: { montant_avoirs_tnd: "200.000", reliquat_tnd: "800.000" }
    });

    // 3) Règlement chèque (2026-02-01) : 792.000 + RS 8.000 = 800.000 -> inv1 soldée
    const p1 = (
      await app.inject({
        method: "POST",
        url: "/api/payments",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: client.id,
          date_reglement: "2026-02-01",
          mode_reglement: "CHEQUE",
          montant_encaisse_tnd: "792.000",
          reference_piece: "CHQ-STMT-01",
          banque_emettrice: "BIAT",
          date_echeance_piece: "2026-02-01",
          withholding_tax: {
            taux_rs_pct: "1.00",
            assiette_type: "TTC",
            montant_assiette_tnd: "800.000",
            montant_rs_tnd: "8.000"
          },
          allocations: [{ facture_id: inv1.id, montant_impute_tnd: "800.000" }]
        }
      })
    ).json();

    // 4) Rejet impayé SUIVI_PIECE (2026-02-15) -> reliquat_impaye_tnd = 792.000
    await app.inject({
      method: "POST",
      url: `/api/payments/${p1.id}/bounce`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif_rejet: "Chèque sans provision",
        date_rejet: "2026-02-15",
        frais_rejet_tnd: "0.000",
        debiter_frais_bancaires: false
      }
    });

    // 5) Régularisation partielle espèces (2026-03-01) : 300.000 -> reliquat_impaye_tnd = 492.000
    const p2Res = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: client.id,
        date_reglement: "2026-03-01",
        mode_reglement: "ESPECES",
        compte_tresorerie_id: cashAId,
        montant_encaisse_tnd: "300.000",
        regularizations: [{ reglement_impaye_id: p1.id, montant_impute_tnd: "300.000" }]
      }
    });
    expect(p2Res.statusCode).toBe(201);

    // Full statement check
    const fullStmt = (
      await app.inject({
        method: "GET",
        url: `/api/clients/${client.id}/statement`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();

    expect(fullStmt.soldeInitialTnd).toBe("0.000");
    expect(fullStmt.totalDebitTnd).toBe("1792.000"); // 1000.000 (FAC) + 792.000 (REJET)
    expect(fullStmt.totalCreditTnd).toBe("1300.000"); // 200.000 (AV) + 800.000 (REG) + 300.000 (REGUL)
    expect(fullStmt.soldeFinalTnd).toBe("492.000");
    expect(fullStmt.creanceOuverteActuelleTnd).toBe("492.000");
    expect(fullStmt.isReconciled).toBe(true);
    expect(fullStmt.lignes.map((l: { typeMouvement: string }) => l.typeMouvement)).toEqual([
      "FACTURE",
      "AVOIR",
      "REGLEMENT",
      "REJET_IMPAYE",
      "REGULARISATION_IMPAYE"
    ]);

    // Statement with dateFrom = 2026-02-01 -> soldeInitial = 1000 - 200 = 800.000
    const filteredStmt = (
      await app.inject({
        method: "GET",
        url: `/api/clients/${client.id}/statement?dateFrom=2026-02-01`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();

    expect(filteredStmt.soldeInitialTnd).toBe("800.000");
    expect(filteredStmt.soldeFinalTnd).toBe("492.000");
    expect(filteredStmt.isReconciled).toBe(true);
    expect(filteredStmt.lignes).toHaveLength(3);
  });

  it("5. Alertes, Compteurs, Statut risque & filtrage RBAC serveur (x-user-permissions)", async () => {
    const client = await createCustomer(TENANT_A, USER_A, "C360-ALERT", {
      plafond: "1000.000",
      encoursConsomme: "1200.000" // > 100% => PLAFOND_ATTEINT
    });
    const today = daysOffsetIso(0);

    // 1 BL non facturé
    await testPrisma.deliveryNote.create({
      data: {
        tenant_id: TENANT_A,
        numero_bl: "BL-360-01",
        has_legal_number: true,
        exercice_comptable: new Date().getUTCFullYear(),
        client_id: client.id,
        secteur_zone_id: sectorAId,
        date_livraison: new Date(`${today}T00:00:00.000Z`),
        statut: "VALIDE",
        montant_ht: "400.000",
        montant_ttc: "476.000",
        client_snapshot_json: { raison_sociale: "Client Alert" },
        created_by: USER_A,
        updated_by: USER_A
      }
    });

    // 1 Devis expirant dans 3 jours
    await testPrisma.salesQuote.create({
      data: {
        tenant_id: TENANT_A,
        numero_devis: "DEV-360-01",
        client_id: client.id,
        date_devis: new Date(`${today}T00:00:00.000Z`),
        date_expiration: new Date(`${daysOffsetIso(3)}T00:00:00.000Z`),
        date_livraison_prevue: new Date(`${daysOffsetIso(10)}T00:00:00.000Z`),
        modalite_paiement_id: paymentTermAId,
        commercial_user_id: USER_A,
        statut: "VALIDE",
        total_ttc: "600.000",
        created_by: USER_A,
        updated_by: USER_A
      }
    });

    const fullDash = (
      await app.inject({
        method: "GET",
        url: `/api/clients/${client.id}/dashboard`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();

    expect(fullDash.profil.statutRisque).toBe("PLAFOND_ATTEINT");
    expect(fullDash.alertes.alertePlafond).toEqual({
      active: true,
      ratioPct: 120,
      niveau: "CRITICAL"
    });
    expect(fullDash.alertes.blNonFactures).toEqual({ nb: 1, montantEstimeTnd: "476.000" });
    expect(fullDash.alertes.devisExpirantBientot).toEqual({ nb: 1, montantTnd: "600.000" });
    expect(fullDash.compteurs.bonsLivraison).toBe(1);
    expect(fullDash.compteurs.devis).toBe(1);
    expect(fullDash.activiteRecente.length).toBe(2);

    // Defense-in-depth: sales-only user cannot see treasury/RS aggregates
    const salesOnlyDash = (
      await app.inject({
        method: "GET",
        url: `/api/clients/${client.id}/dashboard`,
        headers: headersFor(TENANT_A, USER_A, ["sales:read", "referentials:read"])
      })
    ).json();

    expect(salesOnlyDash.permissionsScope).toEqual({ sales: true, treasury: false });
    expect(salesOnlyDash.kpis.portefeuilleEnCoursTnd).toBeNull();
    expect(salesOnlyDash.kpis.rsEnAttenteTnd).toBeNull();
    expect(salesOnlyDash.compteurs.reglements).toBeNull();
    expect(salesOnlyDash.compteurs.devis).toBe(1);
  });

  it("6. Isolation multi-tenant : tenantB ne peut ni lire le dashboard ni le statement d'un client de tenantA (404)", async () => {
    const clientA = await createCustomer(TENANT_A, USER_A, "C360-ISO");

    const dashRes = await app.inject({
      method: "GET",
      url: `/api/clients/${clientA.id}/dashboard`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(dashRes.statusCode).toBe(404);

    const stmtRes = await app.inject({
      method: "GET",
      url: `/api/clients/${clientA.id}/statement`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(stmtRes.statusCode).toBe(404);

    const pdfRes = await app.inject({
      method: "GET",
      url: `/api/clients/${clientA.id}/statement/pdf`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(pdfRes.statusCode).toBe(404);

    const analyticsRes = await app.inject({
      method: "GET",
      url: `/api/clients/${clientA.id}/analytics`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(analyticsRes.statusCode).toBe(404);
  });

  it("7. Export PDF Relevé de compte : 200 application/pdf valide en FR et AR, respecte dateFrom/dateTo et valide les dates", async () => {
    const client = await createCustomer(TENANT_A, USER_A, "C360-PDF");
    const today = daysOffsetIso(0);
    const future = daysOffsetIso(30);

    await createValidatedInvoice(
      TENANT_A,
      USER_A,
      client.id,
      "FAC-PDF-01",
      "1250.500",
      today,
      future
    );

    const pdfFrRes = await app.inject({
      method: "GET",
      url: `/api/clients/${client.id}/statement/pdf?dateFrom=${daysOffsetIso(-30)}&dateTo=${today}&lang=fr`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(pdfFrRes.statusCode).toBe(200);
    expect(pdfFrRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfFrRes.rawPayload.length).toBeGreaterThan(500);
    expect(pdfFrRes.rawPayload.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const pdfArRes = await app.inject({
      method: "GET",
      url: `/api/clients/${client.id}/statement/pdf?lang=ar`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(pdfArRes.statusCode).toBe(200);
    expect(pdfArRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfArRes.rawPayload.length).toBeGreaterThan(500);
    expect(pdfArRes.rawPayload.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    // Invalid date range => 400
    const badRangeRes = await app.inject({
      method: "GET",
      url: `/api/clients/${client.id}/statement/pdf?dateFrom=2026-12-31&dateTo=2026-01-01`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(badRangeRes.statusCode).toBe(400);
  });

  it("8. Analytics Client 360° : CA mensuel N vs N-1 (Factures - Avoirs, hors brouillons), Top Articles net, DSO réel & ponctualité", async () => {
    const client = await createCustomer(TENANT_A, USER_A, "C360-ANA");

    // Seed 1 VAT rate + 1 family + 1 subfamily + 2 articles
    const vat = await testPrisma.vatRate.create({
      data: {
        tenant_id: TENANT_A,
        code: "TVA19-ANA",
        taux: "19.00",
        libelle: "TVA 19%",
        created_by: USER_A,
        updated_by: USER_A
      }
    });
    const vocabTypeArt = await testPrisma.vocabularyType.create({
      data: {
        tenant_id: TENANT_A,
        code: "TYPE_ART_ANA",
        libelle_fr: "Type Article",
        created_by: USER_A,
        updated_by: USER_A
      }
    });
    const vocabArt = await testPrisma.vocabulary.create({
      data: {
        tenant_id: TENANT_A,
        type_vocabulaire_id: vocabTypeArt.id,
        code: "PRODUIT_ANA",
        libelle_fr: "Produit",
        created_by: USER_A,
        updated_by: USER_A
      }
    });
    const family = await testPrisma.articleFamily.create({
      data: {
        tenant_id: TENANT_A,
        code: "FAM-ANA",
        libelle_fr: "Famille Ana",
        nature_id: vocabArt.id,
        tva_defaut_id: vat.id,
        compte_produit: "701000",
        created_by: USER_A,
        updated_by: USER_A
      }
    });
    const subFamily = await testPrisma.articleSubFamily.create({
      data: {
        tenant_id: TENANT_A,
        famille_id: family.id,
        code: "SFAM-ANA",
        libelle_fr: "Sous-Famille Ana",
        path: "/FAM-ANA/SFAM-ANA",
        created_by: USER_A,
        updated_by: USER_A
      }
    });
    const artA = await testPrisma.articleService.create({
      data: {
        tenant_id: TENANT_A,
        code: "ART-ANA-A",
        type_article_id: vocabArt.id,
        designation_fr: "Compresseur Pro",
        famille_id: family.id,
        sous_famille_id: subFamily.id,
        unite_id: vocabArt.id,
        created_by: USER_A,
        updated_by: USER_A
      }
    });
    const artB = await testPrisma.articleService.create({
      data: {
        tenant_id: TENANT_A,
        code: "ART-ANA-B",
        type_article_id: vocabArt.id,
        designation_fr: "Filtre Standard",
        famille_id: family.id,
        sous_famille_id: subFamily.id,
        unite_id: vocabArt.id,
        created_by: USER_A,
        updated_by: USER_A
      }
    });

    const today = daysOffsetIso(0);
    const inv1Date = daysOffsetIso(-40);
    const inv1Due = daysOffsetIso(-10); // 30 days term
    const inv1Paid = daysOffsetIso(-20); // paid 20 days after invoice (on time, -10d vs due)

    const inv2Date = daysOffsetIso(-50);
    const inv2Due = daysOffsetIso(-20); // 30 days term
    const inv2Paid = daysOffsetIso(-10); // paid 40 days after invoice (10 days late)

    // Current year settled invoice 1: 1000.000 HT (Art A qty 2 x 500)
    const inv1 = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      client.id,
      "FAC-ANA-01",
      "1000.000",
      inv1Date,
      inv1Due
    );
    await testPrisma.salesInvoiceLine.create({
      data: {
        tenant_id: TENANT_A,
        facture_id: inv1.id,
        ordre: 1,
        article_id: artA.id,
        code_article_snapshot: artA.code,
        designation_snapshot_fr: artA.designation_fr,
        unite_code_snapshot: "U",
        quantite: "2.000",
        prix_unitaire_ht: "500.000",
        tarif_source: "MANUEL",
        tva_id: vat.id,
        tva_code_snapshot: vat.code,
        taux_tva_theorique: "19.00",
        taux_tva_effectif: "19.00",
        brut_ht: "1000.000",
        montant_remise: "0.000",
        net_ht: "1000.000",
        montant_fodec: "0.000",
        base_tva: "1000.000",
        montant_tva: "190.000",
        montant_ttc: "1190.000"
      }
    });

    // Current year settled invoice 2: 500.000 HT (Art B qty 5 x 100)
    const inv2 = await createValidatedInvoice(
      TENANT_A,
      USER_A,
      client.id,
      "FAC-ANA-02",
      "500.000",
      inv2Date,
      inv2Due
    );
    await testPrisma.salesInvoiceLine.create({
      data: {
        tenant_id: TENANT_A,
        facture_id: inv2.id,
        ordre: 1,
        article_id: artB.id,
        code_article_snapshot: artB.code,
        designation_snapshot_fr: artB.designation_fr,
        unite_code_snapshot: "U",
        quantite: "5.000",
        prix_unitaire_ht: "100.000",
        tarif_source: "MANUEL",
        tva_id: vat.id,
        tva_code_snapshot: vat.code,
        taux_tva_theorique: "19.00",
        taux_tva_effectif: "19.00",
        brut_ht: "500.000",
        montant_remise: "0.000",
        net_ht: "500.000",
        montant_fodec: "0.000",
        base_tva: "500.000",
        montant_tva: "95.000",
        montant_ttc: "595.000"
      }
    });

    // Draft invoice (must be excluded from analytics)
    await testPrisma.salesInvoice.create({
      data: {
        tenant_id: TENANT_A,
        reference_facture: "FAC-ANA-DRAFT",
        has_legal_number: false,
        exercice_comptable: new Date().getUTCFullYear(),
        client_id: client.id,
        secteur_zone_id: sectorAId,
        modalite_paiement_id: paymentTermAId,
        date_facture: new Date(`${today}T00:00:00.000Z`),
        date_echeance: new Date(`${today}T00:00:00.000Z`),
        montant_ht: "9999.000",
        montant_ttc: "9999.000",
        net_a_payer_ttc: "9999.000",
        reliquat_tnd: "9999.000",
        statut_facture: "EN_COURS",
        statut_reglement: "NON_REGLEE",
        client_snapshot_json: { raison_sociale: "Client Ana" },
        created_by: USER_A,
        updated_by: USER_A
      }
    });

    // Validated credit note on Art A: -250.000 HT (qty 0.5) => Net Art A = 750.000 HT, qty 1.500
    const cn = await testPrisma.salesCreditNote.create({
      data: {
        tenant_id: TENANT_A,
        reference_avoir: "AV-ANA-01",
        has_legal_number: true,
        exercice_comptable: new Date().getUTCFullYear(),
        client_id: client.id,
        type_avoir: "PARTIAL",
        date_avoir: new Date(`${inv1Date}T00:00:00.000Z`),
        motif_id: reasonAId,
        montant_ht: "250.000",
        montant_ttc: "297.500",
        statut: "VALIDEE",
        client_snapshot_json: { raison_sociale: "Client Ana" },
        created_by: USER_A,
        updated_by: USER_A
      }
    });
    await testPrisma.salesCreditNoteLine.create({
      data: {
        tenant_id: TENANT_A,
        avoir_id: cn.id,
        ordre: 1,
        article_id: artA.id,
        code_article_snapshot: artA.code,
        designation_snapshot_fr: artA.designation_fr,
        unite_code_snapshot: "U",
        quantite: "0.500",
        prix_unitaire_ht: "500.000",
        tva_id: vat.id,
        tva_code_snapshot: vat.code,
        taux_tva_theorique: "19.00",
        taux_tva_effectif: "19.00",
        brut_ht: "250.000",
        montant_remise: "0.000",
        net_ht: "250.000",
        montant_fodec: "0.000",
        base_tva: "250.000",
        montant_tva: "47.500",
        montant_ttc: "297.500"
      }
    });

    // Previous year (N-1) invoice: 1000.000 HT (same month last year)
    const prevYearDate = `${Number(inv1Date.slice(0, 4)) - 1}${inv1Date.slice(4)}`;
    await createValidatedInvoice(
      TENANT_A,
      USER_A,
      client.id,
      "FAC-ANA-N1",
      "1000.000",
      prevYearDate,
      prevYearDate
    );

    // Settle inv1 (on time: 20d) & inv2 (10d late: 40d) via cash payments
    const pay1Res = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: client.id,
        date_reglement: inv1Paid,
        mode_reglement: "ESPECES",
        montant_encaisse_tnd: "1000.000",
        compte_tresorerie_id: cashAId,
        allocations: [{ facture_id: inv1.id, montant_impute_tnd: "1000.000" }]
      }
    });
    expect(pay1Res.statusCode).toBe(201);

    const pay2Res = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: client.id,
        date_reglement: inv2Paid,
        mode_reglement: "ESPECES",
        montant_encaisse_tnd: "500.000",
        compte_tresorerie_id: cashAId,
        allocations: [{ facture_id: inv2.id, montant_impute_tnd: "500.000" }]
      }
    });
    expect(pay2Res.statusCode).toBe(201);

    const anaRes = await app.inject({
      method: "GET",
      url: `/api/clients/${client.id}/analytics?period=12m&topLimit=10`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(anaRes.statusCode).toBe(200);
    const ana = anaRes.json();

    // Monthly evolution: 12 months, Total N = (1000 + 500 - 250) = 1250.000, Total N-1 = 1000.000, +25.00%
    expect(ana.evolutionCaMensuel).toHaveLength(12);
    expect(ana.totalCaNetNTnd).toBe("1250.000");
    expect(ana.totalCaNetN1Tnd).toBe("1000.000");
    expect(ana.variationPourcent).toBe("+25.00");

    // Top Articles: Art A (750.000 HT, 60%) before Art B (500.000 HT, 40%)
    expect(ana.topArticles).toHaveLength(2);
    expect(ana.topArticles[0]).toMatchObject({
      code: "ART-ANA-A",
      quantiteNette: "1.500",
      caNetHtTnd: "750.000",
      partCaPourcent: 60
    });
    expect(ana.topArticles[1]).toMatchObject({
      code: "ART-ANA-B",
      quantiteNette: "5.000",
      caNetHtTnd: "500.000",
      partCaPourcent: 40
    });

    // Payment behavior:
    // Weighted DSO = (20*1000 + 40*500) / 1500 = 40000/1500 = 26.7 days
    expect(ana.comportementPaiement.nbFacturesAnalysees).toBe(2);
    expect(ana.comportementPaiement.dsoReelJours).toBe(26.7);
    expect(ana.comportementPaiement.tauxPaiementATempsPourcent).toBe(50);
    expect(ana.comportementPaiement.retardMoyenJours).toBe(10);
    expect(ana.comportementPaiement.nbIncidentsImpayes12m).toBe(0);
  });

  it("9. Analytics Client 360° : comportement propre lorsque le client a 0 facture réglée", async () => {
    const emptyClient = await createCustomer(TENANT_A, USER_A, "C360-EMPTY");

    const res = await app.inject({
      method: "GET",
      url: `/api/clients/${emptyClient.id}/analytics?period=12m`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();

    expect(body.evolutionCaMensuel).toHaveLength(12);
    expect(body.totalCaNetNTnd).toBe("0.000");
    expect(body.variationPourcent).toBeNull();
    expect(body.topArticles).toEqual([]);
    expect(body.comportementPaiement).toMatchObject({
      dsoReelJours: null,
      tauxPaiementATempsPourcent: null,
      retardMoyenJours: null,
      nbFacturesAnalysees: 0,
      nbIncidentsImpayes12m: 0,
      montantIncidentsImpayes12mTnd: "0.000"
    });
  });
});
