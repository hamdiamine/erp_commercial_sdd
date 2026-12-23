import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PrismaClient } from "./generated/prisma/index.js";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import { PrismaQuotesRepository } from "./modules/quotes/quotes.repository.js";
import { PrismaOrdersRepository } from "./modules/orders/orders.repository.js";
import { PrismaDeliveryNotesRepository } from "./modules/delivery-notes/delivery-notes.repository.js";
import { PrismaInvoicesRepository } from "./modules/invoices/invoices.repository.js";
import { PrismaCreditNotesRepository } from "./modules/credit-notes/credit-notes.repository.js";
import { PrismaPaymentsRepository } from "./modules/payments/payments.repository.js";
import { PrismaTreasuryRemittancesRepository } from "./modules/treasury-remittances/treasury-remittances.repository.js";
import type {
  InvoiceLinkedPaymentItem,
  LinkedDocumentsGroup
} from "./lib/document-links.js";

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

interface BaseFixture {
  customerId: string;
  sectorId: string;
  termId: string;
  vatId: string;
  articleId: string;
  motifId: string;
  bankId: string;
  cashId: string;
}

describe("Bidirectional Linked Documents (documentsLies) — 7 GET /:id endpoints", () => {
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let fixtureA: BaseFixture;
  let fixtureB: BaseFixture;

  async function seedBase(tenantId: string, userId: string, suffix: string): Promise<BaseFixture> {
    const vocabType = await prisma.vocabularyType.create({
      data: {
        tenant_id: tenantId,
        code: `TYPE_${suffix}`,
        libelle_fr: "Type",
        created_by: userId,
        updated_by: userId
      }
    });
    const vocab = await prisma.vocabulary.create({
      data: {
        tenant_id: tenantId,
        type_vocabulaire_id: vocabType.id,
        code: `VAL_${suffix}`,
        libelle_fr: "Valeur",
        created_by: userId,
        updated_by: userId
      }
    });
    const sector = await prisma.sectorZone.create({
      data: {
        tenant_id: tenantId,
        code: `SEC_${suffix}`,
        libelle_fr: "Tunis",
        type_entite_id: vocab.id,
        path: `/SEC_${suffix}`,
        created_by: userId,
        updated_by: userId
      }
    });
    const vat = await prisma.vatRate.create({
      data: {
        tenant_id: tenantId,
        code: `TVA19_${suffix}`,
        taux: "19.00",
        libelle: "TVA 19%",
        created_by: userId,
        updated_by: userId
      }
    });
    const family = await prisma.articleFamily.create({
      data: {
        tenant_id: tenantId,
        code: `FAM_${suffix}`,
        libelle_fr: "Famille",
        nature_id: vocab.id,
        tva_defaut_id: vat.id,
        compte_produit: "701000",
        created_by: userId,
        updated_by: userId
      }
    });
    const subFamily = await prisma.articleSubFamily.create({
      data: {
        tenant_id: tenantId,
        code: `SFAM_${suffix}`,
        famille_id: family.id,
        path: `/FAM_${suffix}/SFAM_${suffix}`,
        libelle_fr: "Sous-famille",
        created_by: userId,
        updated_by: userId
      }
    });
    const article = await prisma.articleService.create({
      data: {
        tenant_id: tenantId,
        code: `ART_${suffix}`,
        type_article_id: vocab.id,
        designation_fr: "Article Test",
        famille_id: family.id,
        sous_famille_id: subFamily.id,
        unite_id: vocab.id,
        created_by: userId,
        updated_by: userId
      }
    });
    const category = await prisma.customerCategory.create({
      data: {
        tenant_id: tenantId,
        code: `CAT_${suffix}`,
        libelle_fr: "PME",
        created_by: userId,
        updated_by: userId
      }
    });
    const term = await prisma.paymentTerm.create({
      data: {
        tenant_id: tenantId,
        code: `CHQ30_${suffix}`,
        libelle_fr: "Chèque 30j",
        mode_reglement: "CHEQUE",
        base_calcul_echeance: "DATE_FACTURATION",
        nb_jours: 30,
        nb_echeances: 1,
        tranches_json: [{ numero: 1, pourcentage: 100, jours: 30 }],
        created_by: userId,
        updated_by: userId
      }
    });
    const motif = await prisma.reasonAction.create({
      data: {
        tenant_id: tenantId,
        code: `MOTIF_${suffix}`,
        categorie_usage: "MOTIF_RECLAMATION",
        libelle_fr: "Erreur de facturation",
        created_by: userId,
        updated_by: userId
      }
    });
    const customer = await prisma.customer.create({
      data: {
        tenant_id: tenantId,
        code_client: `CLI-${suffix}`,
        raison_sociale: `Client ${suffix} SARL`,
        matricule_fiscal: `1234567/${suffix}/M/000`,
        email_facturation: `billing-${suffix.toLowerCase()}@test.tn`,
        telephone: "+21671000000",
        adresse: "Tunis",
        categorie_client_id: category.id,
        niveau_risque: "SOLVABLE",
        secteur_zone_id: sector.id,
        commercial_user_id: userId,
        modalite_paiement_id: term.id,
        encours_autorise_tnd: "100000.000",
        created_by: userId,
        updated_by: userId
      }
    });
    const bank = await prisma.treasuryAccount.create({
      data: {
        tenant_id: tenantId,
        code: `BIAT-${suffix}`,
        libelle_fr: `Compte BIAT ${suffix}`,
        type_compte: "BANQUE",
        banque_nom: "BIAT",
        rib_iban: "08001000123456789012",
        solde_initial_tnd: "5000.000",
        solde_courant_tnd: "5000.000",
        created_by: userId,
        updated_by: userId
      }
    });
    const cash = await prisma.treasuryAccount.create({
      data: {
        tenant_id: tenantId,
        code: `CAISSE-${suffix}`,
        libelle_fr: `Caisse ${suffix}`,
        type_compte: "CAISSE",
        solde_initial_tnd: "1000.000",
        solde_courant_tnd: "1000.000",
        created_by: userId,
        updated_by: userId
      }
    });

    return {
      customerId: customer.id,
      sectorId: sector.id,
      termId: term.id,
      vatId: vat.id,
      articleId: article.id,
      motifId: motif.id,
      bankId: bank.id,
      cashId: cash.id
    };
  }

  async function cleanupTenant(tenantId: string) {
    await prisma.paymentRegularization.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.bankRemittanceLine.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.treasuryMovement.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.bankRemittance.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.paymentAllocation.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.withholdingTax.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.customerPayment.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.creditNoteInvoiceLink.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.salesCreditNoteLine.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.salesCreditNote.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.invoiceDeliveryNoteLink.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.paymentSchedule.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.salesInvoiceLine.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.salesInvoice.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.deliveryNoteLine.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.deliveryNote.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.salesOrderLine.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.salesOrder.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.salesQuoteLine.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.salesQuote.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.treasuryAccount.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.customer.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.reasonAction.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.paymentTerm.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.customerCategory.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.articleService.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.articleSubFamily.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.articleFamily.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.vatRate.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.sectorZone.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.vocabulary.deleteMany({ where: { tenant_id: tenantId } });
    await prisma.vocabularyType.deleteMany({ where: { tenant_id: tenantId } });
  }

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: DB_URL } } });
    const publisher = new InMemoryCommercialEventPublisher();
    app = buildApp({
      quotesRepository: new PrismaQuotesRepository(prisma),
      ordersRepository: new PrismaOrdersRepository(prisma),
      deliveryNotesRepository: new PrismaDeliveryNotesRepository(prisma),
      invoicesRepository: new PrismaInvoicesRepository(prisma),
      creditNotesRepository: new PrismaCreditNotesRepository(prisma),
      paymentsRepository: new PrismaPaymentsRepository(prisma),
      treasuryRemittancesRepository: new PrismaTreasuryRemittancesRepository(prisma),
      eventPublisher: publisher
    });
    await app.ready();

    fixtureA = await seedBase(TENANT_A, USER_A, "A");
    fixtureB = await seedBase(TENANT_B, USER_B, "B");
  });

  afterAll(async () => {
    await cleanupTenant(TENANT_A);
    await cleanupTenant(TENANT_B);
    await app.close();
    await prisma.$disconnect();
  });

  it("1. Full commercial chain Devis -> BC -> BL -> Facture -> Avoir returns bidirectional documentsLies", async () => {
    const quote = await prisma.salesQuote.create({
      data: {
        tenant_id: TENANT_A,
        numero_devis: "DEV-2026-00001",
        client_id: fixtureA.customerId,
        date_devis: new Date("2026-06-01T00:00:00.000Z"),
        date_expiration: new Date("2026-07-01T00:00:00.000Z"),
        date_livraison_prevue: new Date("2026-06-10T00:00:00.000Z"),
        modalite_paiement_id: fixtureA.termId,
        commercial_user_id: USER_A,
        statut: "CONVERTI",
        total_ttc: "1190.000",
        created_by: USER_A,
        updated_by: USER_A,
        lignes: {
          create: {
            tenant_id: TENANT_A,
            ordre: 1,
            article_id: fixtureA.articleId,
            code_article_snapshot: "ART_A",
            designation_snapshot_fr: "Article Test",
            unite_code_snapshot: "U",
            quantite: "10.000",
            qte_commandee: "10.000",
            prix_unitaire_ht: "100.000",
            tarif_source: "TARIF_GLOBAL",
            tva_id: fixtureA.vatId,
            tva_code_snapshot: "TVA19",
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
        }
      },
      include: { lignes: true }
    });

    const order = await prisma.salesOrder.create({
      data: {
        tenant_id: TENANT_A,
        numero_commande: "CMD-2026-00001",
        devis_id: quote.id,
        client_id: fixtureA.customerId,
        secteur_zone_id: fixtureA.sectorId,
        date_commande: new Date("2026-06-02T00:00:00.000Z"),
        date_livraison_prevue: new Date("2026-06-10T00:00:00.000Z"),
        modalite_paiement_id: fixtureA.termId,
        responsable_suivi_id: USER_A,
        statut: "LIVREE",
        total_ttc: "1190.000",
        client_snapshot_json: { raison_sociale: "Client A SARL" },
        created_by: USER_A,
        updated_by: USER_A,
        lignes: {
          create: {
            tenant_id: TENANT_A,
            devis_ligne_id: quote.lignes[0]!.id,
            ordre: 1,
            article_id: fixtureA.articleId,
            code_article_snapshot: "ART_A",
            designation_snapshot_fr: "Article Test",
            unite_code_snapshot: "U",
            qte_commandee: "10.000",
            qte_livree: "10.000",
            qte_facturee: "10.000",
            prix_unitaire_ht: "100.000",
            tarif_source: "TARIF_GLOBAL",
            tva_id: fixtureA.vatId,
            tva_code_snapshot: "TVA19",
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
        }
      },
      include: { lignes: true }
    });

    const bl = await prisma.deliveryNote.create({
      data: {
        tenant_id: TENANT_A,
        numero_bl: "BL-2026-00001",
        has_legal_number: true,
        exercice_comptable: 2026,
        commande_id: order.id,
        client_id: fixtureA.customerId,
        secteur_zone_id: fixtureA.sectorId,
        date_livraison: new Date("2026-06-05T00:00:00.000Z"),
        statut: "FACTURE",
        montant_ttc: "1190.000",
        client_snapshot_json: { raison_sociale: "Client A SARL" },
        created_by: USER_A,
        updated_by: USER_A,
        lignes: {
          create: {
            tenant_id: TENANT_A,
            commande_ligne_id: order.lignes[0]!.id,
            ordre: 1,
            article_id: fixtureA.articleId,
            code_article_snapshot: "ART_A",
            designation_snapshot_fr: "Article Test",
            unite_code_snapshot: "U",
            qte_livree: "10.000",
            qte_facturee: "10.000",
            prix_unitaire_ht: "100.000",
            tarif_source: "TARIF_GLOBAL",
            tva_id: fixtureA.vatId,
            tva_code_snapshot: "TVA19",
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
        }
      },
      include: { lignes: true }
    });

    const invoice = await prisma.salesInvoice.create({
      data: {
        tenant_id: TENANT_A,
        reference_facture: "FAC-2026-00001",
        has_legal_number: true,
        exercice_comptable: 2026,
        commande_id: order.id,
        client_id: fixtureA.customerId,
        secteur_zone_id: fixtureA.sectorId,
        modalite_paiement_id: fixtureA.termId,
        date_facture: new Date("2026-06-06T00:00:00.000Z"),
        date_echeance: new Date("2026-07-06T00:00:00.000Z"),
        montant_ht: "1000.000",
        montant_tva: "190.000",
        timbre_fiscal_applique: true,
        timbre_fiscal: "1.000",
        montant_ttc: "1191.000",
        net_a_payer_ttc: "1191.000",
        reliquat_tnd: "1191.000",
        client_snapshot_json: { raison_sociale: "Client A SARL" },
        statut_facture: "VALIDEE",
        statut_reglement: "NON_REGLEE",
        created_by: USER_A,
        updated_by: USER_A,
        delivery_note_links: {
          create: {
            tenant_id: TENANT_A,
            bon_livraison_id: bl.id
          }
        },
        lignes: {
          create: {
            tenant_id: TENANT_A,
            commande_ligne_id: order.lignes[0]!.id,
            bl_ligne_id: bl.lignes[0]!.id,
            ordre: 1,
            article_id: fixtureA.articleId,
            code_article_snapshot: "ART_A",
            designation_snapshot_fr: "Article Test",
            unite_code_snapshot: "U",
            quantite: "10.000",
            prix_unitaire_ht: "100.000",
            tarif_source: "TARIF_GLOBAL",
            tva_id: fixtureA.vatId,
            tva_code_snapshot: "TVA19",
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
        }
      }
    });

    const creditNote = await prisma.salesCreditNote.create({
      data: {
        tenant_id: TENANT_A,
        reference_avoir: "AV-2026-00001",
        has_legal_number: true,
        exercice_comptable: 2026,
        client_id: fixtureA.customerId,
        type_avoir: "PARTIAL",
        nature_avoir: "QUANTITATIF",
        date_avoir: new Date("2026-06-08T00:00:00.000Z"),
        motif_id: fixtureA.motifId,
        montant_ttc: "119.000",
        client_snapshot_json: { raison_sociale: "Client A SARL" },
        statut: "VALIDEE",
        created_by: USER_A,
        updated_by: USER_A,
        factures: {
          create: {
            tenant_id: TENANT_A,
            facture_id: invoice.id,
            montant_impute_tnd: "119.000"
          }
        }
      }
    });

    // GET Quote
    const quoteRes = await app.inject({
      method: "GET",
      url: `/api/sales/quotes/${quote.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(quoteRes.statusCode).toBe(200);
    const quoteLinks = quoteRes.json().documentsLies as LinkedDocumentsGroup;
    expect(quoteLinks.tiers.map((l) => [l.docType, l.id])).toContainEqual([
      "CLIENT",
      fixtureA.customerId
    ]);
    expect(quoteLinks.aval.map((l) => [l.docType, l.id, l.numero])).toEqual(
      expect.arrayContaining([
        ["ORDER", order.id, "CMD-2026-00001"],
        ["DELIVERY_NOTE", bl.id, "BL-2026-00001"],
        ["INVOICE", invoice.id, "FAC-2026-00001"]
      ])
    );

    // GET Order
    const orderRes = await app.inject({
      method: "GET",
      url: `/api/sales/orders/${order.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(orderRes.statusCode).toBe(200);
    const orderLinks = orderRes.json().documentsLies as LinkedDocumentsGroup;
    expect(orderLinks.amont.map((l) => [l.docType, l.id, l.numero])).toContainEqual([
      "QUOTE",
      quote.id,
      "DEV-2026-00001"
    ]);
    expect(orderLinks.aval.map((l) => [l.docType, l.id, l.numero])).toEqual(
      expect.arrayContaining([
        ["DELIVERY_NOTE", bl.id, "BL-2026-00001"],
        ["INVOICE", invoice.id, "FAC-2026-00001"]
      ])
    );

    // GET Delivery Note
    const blRes = await app.inject({
      method: "GET",
      url: `/api/sales/delivery-notes/${bl.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(blRes.statusCode).toBe(200);
    const blLinks = blRes.json().documentsLies as LinkedDocumentsGroup;
    expect(blLinks.amont.map((l) => [l.docType, l.id])).toEqual(
      expect.arrayContaining([
        ["QUOTE", quote.id],
        ["ORDER", order.id]
      ])
    );
    expect(blLinks.aval.map((l) => [l.docType, l.id])).toContainEqual(["INVOICE", invoice.id]);

    // GET Invoice
    const invRes = await app.inject({
      method: "GET",
      url: `/api/sales/invoices/${invoice.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invRes.statusCode).toBe(200);
    const invLinks = invRes.json().documentsLies as LinkedDocumentsGroup;
    expect(invLinks.amont.map((l) => [l.docType, l.id])).toEqual(
      expect.arrayContaining([
        ["QUOTE", quote.id],
        ["ORDER", order.id],
        ["DELIVERY_NOTE", bl.id]
      ])
    );
    expect(invLinks.aval.map((l) => [l.docType, l.id])).toContainEqual([
      "CREDIT_NOTE",
      creditNote.id
    ]);

    // GET Credit Note
    const cnRes = await app.inject({
      method: "GET",
      url: `/api/sales/credit-notes/${creditNote.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(cnRes.statusCode).toBe(200);
    const cnLinks = cnRes.json().documentsLies as LinkedDocumentsGroup;
    expect(cnLinks.amont.map((l) => [l.docType, l.id])).toEqual(
      expect.arrayContaining([
        ["INVOICE", invoice.id],
        ["QUOTE", quote.id],
        ["ORDER", order.id],
        ["DELIVERY_NOTE", bl.id]
      ])
    );
  });

  it("2. Direct Quote -> Invoice (qte_facturee_directe) & Credit Note with reopened source (REOUVERTE)", async () => {
    const quote = await prisma.salesQuote.create({
      data: {
        tenant_id: TENANT_A,
        numero_devis: "DEV-2026-00002",
        client_id: fixtureA.customerId,
        date_devis: new Date("2026-06-10T00:00:00.000Z"),
        date_expiration: new Date("2026-07-10T00:00:00.000Z"),
        date_livraison_prevue: new Date("2026-06-15T00:00:00.000Z"),
        modalite_paiement_id: fixtureA.termId,
        commercial_user_id: USER_A,
        statut: "VALIDE",
        total_ttc: "595.000",
        created_by: USER_A,
        updated_by: USER_A,
        lignes: {
          create: {
            tenant_id: TENANT_A,
            ordre: 1,
            article_id: fixtureA.articleId,
            code_article_snapshot: "ART_A",
            designation_snapshot_fr: "Article Direct",
            unite_code_snapshot: "U",
            quantite: "5.000",
            qte_facturee_directe: "5.000",
            prix_unitaire_ht: "100.000",
            tarif_source: "TARIF_GLOBAL",
            tva_id: fixtureA.vatId,
            tva_code_snapshot: "TVA19",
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
        }
      },
      include: { lignes: true }
    });

    const directInvoice = await prisma.salesInvoice.create({
      data: {
        tenant_id: TENANT_A,
        reference_facture: "FAC-2026-00002",
        has_legal_number: true,
        exercice_comptable: 2026,
        devis_id: quote.id,
        valant_bl: true,
        client_id: fixtureA.customerId,
        secteur_zone_id: fixtureA.sectorId,
        modalite_paiement_id: fixtureA.termId,
        date_facture: new Date("2026-06-11T00:00:00.000Z"),
        date_echeance: new Date("2026-07-11T00:00:00.000Z"),
        montant_ht: "500.000",
        montant_tva: "95.000",
        timbre_fiscal_applique: true,
        timbre_fiscal: "1.000",
        montant_ttc: "596.000",
        net_a_payer_ttc: "596.000",
        reliquat_tnd: "0.000",
        client_snapshot_json: { raison_sociale: "Client A SARL" },
        statut_facture: "ANNULEE_PAR_AVOIR",
        statut_reglement: "ANNULEE_PAR_AVOIR",
        created_by: USER_A,
        updated_by: USER_A,
        lignes: {
          create: {
            tenant_id: TENANT_A,
            devis_ligne_id: quote.lignes[0]!.id,
            ordre: 1,
            article_id: fixtureA.articleId,
            code_article_snapshot: "ART_A",
            designation_snapshot_fr: "Article Direct",
            unite_code_snapshot: "U",
            quantite: "5.000",
            prix_unitaire_ht: "100.000",
            tarif_source: "TARIF_GLOBAL",
            tva_id: fixtureA.vatId,
            tva_code_snapshot: "TVA19",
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
        }
      }
    });

    const reopenCreditNote = await prisma.salesCreditNote.create({
      data: {
        tenant_id: TENANT_A,
        reference_avoir: "AV-2026-00002",
        has_legal_number: true,
        exercice_comptable: 2026,
        client_id: fixtureA.customerId,
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: new Date("2026-06-12T00:00:00.000Z"),
        motif_id: fixtureA.motifId,
        reouvrir_source_pour_refacturation: true,
        sources_reouvertes: true,
        sources_reouvertes_at: new Date("2026-06-12T10:00:00.000Z"),
        sources_reouvertes_par: USER_A,
        montant_ttc: "596.000",
        client_snapshot_json: { raison_sociale: "Client A SARL" },
        statut: "VALIDEE",
        created_by: USER_A,
        updated_by: USER_A,
        factures: {
          create: {
            tenant_id: TENANT_A,
            facture_id: directInvoice.id,
            montant_impute_tnd: "596.000"
          }
        }
      }
    });

    const quoteRes = await app.inject({
      method: "GET",
      url: `/api/sales/quotes/${quote.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(quoteRes.statusCode).toBe(200);
    const quoteLinks = quoteRes.json().documentsLies as LinkedDocumentsGroup;
    expect(quoteLinks.aval.map((l) => [l.docType, l.id])).toContainEqual([
      "INVOICE",
      directInvoice.id
    ]);

    const cnRes = await app.inject({
      method: "GET",
      url: `/api/sales/credit-notes/${reopenCreditNote.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(cnRes.statusCode).toBe(200);
    const cnLinks = cnRes.json().documentsLies as LinkedDocumentsGroup;
    const reopenedQuoteLink = cnLinks.amont.find(
      (l) => l.docType === "QUOTE" && l.id === quote.id
    );
    expect(reopenedQuoteLink).toBeDefined();
    expect(reopenedQuoteLink?.relationStatut).toBe("REOUVERTE");
  });

  it("3. Treasury chain Invoice <-> Payments <-> Remittances (multi-payments, IMPAYE/REGULARISE both directions, 2nd remittance representation, ANNULE allocation)", async () => {
    const inv = await prisma.salesInvoice.create({
      data: {
        tenant_id: TENANT_A,
        reference_facture: "FAC-2026-00010",
        has_legal_number: true,
        exercice_comptable: 2026,
        client_id: fixtureA.customerId,
        secteur_zone_id: fixtureA.sectorId,
        modalite_paiement_id: fixtureA.termId,
        date_facture: new Date("2026-06-01T00:00:00.000Z"),
        date_echeance: new Date("2026-06-30T00:00:00.000Z"),
        montant_ht: "2000.000",
        montant_tva: "380.000",
        timbre_fiscal_applique: true,
        timbre_fiscal: "1.000",
        montant_ttc: "2381.000",
        net_a_payer_ttc: "2381.000",
        montant_regle_tnd: "1000.000",
        reliquat_tnd: "1381.000",
        client_snapshot_json: { raison_sociale: "Client A SARL" },
        statut_facture: "VALIDEE",
        statut_reglement: "REGLEE_PARTIELLEMENT",
        created_by: USER_A,
        updated_by: USER_A
      }
    });

    // Payment 1: Cheque bounced -> represented in 2nd remittance -> later regularized, allocation ANNULE (REOUVERTURE_FACTURE)
    const bouncedCheque = await prisma.customerPayment.create({
      data: {
        tenant_id: TENANT_A,
        numero_reglement: "REG-2026-00001",
        exercice_comptable: 2026,
        client_id: fixtureA.customerId,
        date_reglement: new Date("2026-06-05T00:00:00.000Z"),
        mode_reglement: "CHEQUE",
        montant_encaisse_tnd: "985.000",
        montant_rs_tnd: "15.000",
        montant_total_tnd: "1000.000",
        montant_lettre_tnd: "0.000",
        solde_non_lettre_tnd: "0.000",
        reference_piece: "CHQ-111222",
        statut: "REGULARISE",
        politique_impaye_appliquee: "REOUVERTURE_FACTURE",
        reliquat_impaye_tnd: "0.000",
        nb_rejets: 1,
        created_by: USER_A,
        updated_by: USER_A,
        withholding_tax: {
          create: {
            tenant_id: TENANT_A,
            taux_rs_pct: "1.50",
            assiette_type: "TTC",
            montant_assiette_tnd: "1000.000",
            montant_rs_tnd: "15.000",
            statut_certificat: "RECU",
            created_by: USER_A,
            updated_by: USER_A
          }
        }
      }
    });

    // Payment 2: Cash payment that both allocates to invoice (ACTIF) and regularizes bouncedCheque
    const regPayment = await prisma.customerPayment.create({
      data: {
        tenant_id: TENANT_A,
        numero_reglement: "REG-2026-00002",
        exercice_comptable: 2026,
        client_id: fixtureA.customerId,
        date_reglement: new Date("2026-06-20T00:00:00.000Z"),
        mode_reglement: "ESPECES",
        compte_tresorerie_id: fixtureA.cashId,
        montant_encaisse_tnd: "1000.000",
        montant_rs_tnd: "0.000",
        montant_total_tnd: "1000.000",
        montant_lettre_tnd: "1000.000",
        solde_non_lettre_tnd: "0.000",
        statut: "ENCAISSE",
        created_by: USER_A,
        updated_by: USER_A
      }
    });

    // Allocations: 1 ANNULE (from bouncedCheque) and 1 ACTIF (from regPayment)
    await prisma.paymentAllocation.create({
      data: {
        tenant_id: TENANT_A,
        reglement_id: bouncedCheque.id,
        facture_id: inv.id,
        montant_impute_tnd: "1000.000",
        statut: "ANNULE",
        motif_annulation: "Rejet chèque - réouverture facture",
        created_by: USER_A
      }
    });
    await prisma.paymentAllocation.create({
      data: {
        tenant_id: TENANT_A,
        reglement_id: regPayment.id,
        facture_id: inv.id,
        montant_impute_tnd: "1000.000",
        statut: "ACTIF",
        created_by: USER_A
      }
    });

    // Regularization linking regPayment -> bouncedCheque
    await prisma.paymentRegularization.create({
      data: {
        tenant_id: TENANT_A,
        reglement_regularisation_id: regPayment.id,
        reglement_impaye_id: bouncedCheque.id,
        montant_impute_tnd: "985.000",
        statut: "ACTIF",
        created_by: USER_A
      }
    });

    // 2 Remittances (1st bounced, 2nd representation)
    const bor1 = await prisma.bankRemittance.create({
      data: {
        tenant_id: TENANT_A,
        numero_bordereau: "BOR-2026-00001",
        exercice_comptable: 2026,
        compte_banque_id: fixtureA.bankId,
        type_bordereau: "CHEQUE",
        date_remise: new Date("2026-06-06T00:00:00.000Z"),
        statut: "CLOTURE",
        nb_pieces: 1,
        montant_total_tnd: "985.000",
        created_by: USER_A,
        updated_by: USER_A,
        lignes: {
          create: {
            tenant_id: TENANT_A,
            reglement_id: bouncedCheque.id,
            montant_tnd: "985.000",
            est_representation: false,
            statut_ligne: "IMPAYE"
          }
        }
      }
    });

    const bor2 = await prisma.bankRemittance.create({
      data: {
        tenant_id: TENANT_A,
        numero_bordereau: "BOR-2026-00002",
        exercice_comptable: 2026,
        compte_banque_id: fixtureA.bankId,
        type_bordereau: "CHEQUE",
        date_remise: new Date("2026-06-15T00:00:00.000Z"),
        statut: "REMIS",
        nb_pieces: 1,
        montant_total_tnd: "985.000",
        created_by: USER_A,
        updated_by: USER_A,
        lignes: {
          create: {
            tenant_id: TENANT_A,
            reglement_id: bouncedCheque.id,
            montant_tnd: "985.000",
            est_representation: true,
            statut_ligne: "EN_ATTENTE"
          }
        }
      }
    });

    // 1. Check Invoice GET /:id -> reglementsLies sorted by date_reglement DESC, includes both ACTIF & ANNULE
    const invRes = await app.inject({
      method: "GET",
      url: `/api/sales/invoices/${inv.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invRes.statusCode).toBe(200);
    const invBody = invRes.json();
    const reglementsLies = invBody.reglementsLies as InvoiceLinkedPaymentItem[];
    expect(reglementsLies).toHaveLength(2);
    expect(reglementsLies[0]!.numeroReglement).toBe("REG-2026-00002");
    expect(reglementsLies[0]!.statutLettrage).toBe("ACTIF");
    expect(reglementsLies[1]!.numeroReglement).toBe("REG-2026-00001");
    expect(reglementsLies[1]!.statutLettrage).toBe("ANNULE");
    expect(reglementsLies[1]!.montantRsTnd).toBe("15.000");

    const invLinks = invBody.documentsLies as LinkedDocumentsGroup;
    expect(invLinks.tresorerie).toHaveLength(2);
    expect(invLinks.tresorerie.map((t) => [t.numero, t.relationStatut])).toEqual([
      ["REG-2026-00002", "ACTIF"],
      ["REG-2026-00001", "ANNULE"]
    ]);

    // 2. Check Bounced Cheque GET /:id -> allocations (ANNULE), 2 remittances in chronological order, regularization_in
    const bouncedRes = await app.inject({
      method: "GET",
      url: `/api/payments/${bouncedCheque.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(bouncedRes.statusCode).toBe(200);
    const bouncedLinks = bouncedRes.json().documentsLies as LinkedDocumentsGroup;
    expect(bouncedLinks.amont).toContainEqual(
      expect.objectContaining({
        docType: "INVOICE",
        id: inv.id,
        relationStatut: "ANNULE"
      })
    );
    const remittances = bouncedLinks.tresorerie.filter((l) => l.docType === "REMITTANCE");
    expect(remittances.map((r) => [r.numero, r.relationStatut, r.extra?.estRepresentation])).toEqual([
      ["BOR-2026-00001", "IMPAYE", false],
      ["BOR-2026-00002", "EN_ATTENTE", true]
    ]);
    expect(bouncedLinks.tresorerie).toContainEqual(
      expect.objectContaining({
        docType: "PAYMENT",
        id: regPayment.id,
        relationStatut: "REGULARISE_PAR"
      })
    );

    // 3. Check Regularization Payment GET /:id -> regularization_out + bank/cash account + invoice
    const regRes = await app.inject({
      method: "GET",
      url: `/api/payments/${regPayment.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(regRes.statusCode).toBe(200);
    const regLinks = regRes.json().documentsLies as LinkedDocumentsGroup;
    expect(regLinks.tiers.map((l) => [l.docType, l.id])).toEqual(
      expect.arrayContaining([
        ["CLIENT", fixtureA.customerId],
        ["BANK_ACCOUNT", fixtureA.cashId]
      ])
    );
    expect(regLinks.tresorerie).toContainEqual(
      expect.objectContaining({
        docType: "PAYMENT",
        id: bouncedCheque.id,
        relationStatut: "REGULARISATION_DE"
      })
    );

    // 4. Check Remittance GET /:id -> BANK_ACCOUNT + PAYMENT
    const bor2Res = await app.inject({
      method: "GET",
      url: `/api/treasury/remittances/${bor2.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(bor2Res.statusCode).toBe(200);
    const bor2Links = bor2Res.json().documentsLies as LinkedDocumentsGroup;
    expect(bor2Links.tiers).toContainEqual(
      expect.objectContaining({
        docType: "BANK_ACCOUNT",
        id: fixtureA.bankId
      })
    );
    expect(bor2Links.tresorerie).toContainEqual(
      expect.objectContaining({
        docType: "PAYMENT",
        id: bouncedCheque.id,
        relationStatut: "EN_ATTENTE",
        extra: expect.objectContaining({ estRepresentation: true })
      })
    );

    // Keep bor1 referenced so linter is happy
    expect(bor1.id).toBeTruthy();
  });

  it("4. Strict tenant_id isolation: Tenant B cannot access Tenant A documents or see cross-tenant links", async () => {
    const invA = await prisma.salesInvoice.create({
      data: {
        tenant_id: TENANT_A,
        reference_facture: "FAC-2026-00099",
        has_legal_number: true,
        exercice_comptable: 2026,
        client_id: fixtureA.customerId,
        secteur_zone_id: fixtureA.sectorId,
        modalite_paiement_id: fixtureA.termId,
        date_facture: new Date("2026-06-01T00:00:00.000Z"),
        date_echeance: new Date("2026-06-30T00:00:00.000Z"),
        montant_ht: "100.000",
        montant_ttc: "120.000",
        net_a_payer_ttc: "120.000",
        reliquat_tnd: "120.000",
        client_snapshot_json: { raison_sociale: "Client A SARL" },
        statut_facture: "VALIDEE",
        statut_reglement: "NON_REGLEE",
        created_by: USER_A,
        updated_by: USER_A
      }
    });

    const invB = await prisma.salesInvoice.create({
      data: {
        tenant_id: TENANT_B,
        reference_facture: "FAC-2026-00001",
        has_legal_number: true,
        exercice_comptable: 2026,
        client_id: fixtureB.customerId,
        secteur_zone_id: fixtureB.sectorId,
        modalite_paiement_id: fixtureB.termId,
        date_facture: new Date("2026-06-01T00:00:00.000Z"),
        date_echeance: new Date("2026-06-30T00:00:00.000Z"),
        montant_ht: "200.000",
        montant_ttc: "239.000",
        net_a_payer_ttc: "239.000",
        reliquat_tnd: "239.000",
        client_snapshot_json: { raison_sociale: "Client B SARL" },
        statut_facture: "VALIDEE",
        statut_reglement: "NON_REGLEE",
        created_by: USER_B,
        updated_by: USER_B
      }
    });

    // Cross-tenant GET must return 404
    const crossRes = await app.inject({
      method: "GET",
      url: `/api/sales/invoices/${invA.id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossRes.statusCode).toBe(404);

    // Tenant B GET only contains Tenant B client and zero Tenant A entities
    const resB = await app.inject({
      method: "GET",
      url: `/api/sales/invoices/${invB.id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(resB.statusCode).toBe(200);
    const linksB = resB.json().documentsLies as LinkedDocumentsGroup;
    expect(linksB.tiers.map((t) => t.id)).toEqual([fixtureB.customerId]);
    expect(linksB.amont).toEqual([]);
    expect(linksB.aval).toEqual([]);
    expect(linksB.tresorerie).toEqual([]);
  });
});
