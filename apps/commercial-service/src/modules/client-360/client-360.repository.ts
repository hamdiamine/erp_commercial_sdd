import type { PrismaClient } from "../../generated/prisma/index.js";
import {
  decimalToMillimes,
  formatDateOnlyUtc,
  type OpenBouncedPaymentInput,
  type OpenInvoiceInput,
  type StatementCreditNoteInput,
  type StatementInvoiceInput,
  type StatementPaymentInput
} from "../../lib/customer-receivables.js";
import type { DocumentLinkItem } from "../../lib/document-links.js";

export interface Client360ProfileData {
  id: string;
  code_client: string;
  raison_sociale: string;
  matricule_fiscal: string;
  email_facturation: string;
  telephone: string;
  statut: string;
  niveau_risque: string;
  encours_autorise_tnd: string;
  encours_consomme_tnd: string;
  categorie_client: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  secteur_zone: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
}

export interface Client360DashboardRawData {
  profile: Client360ProfileData;
  encoursLiberationMode: "A_LA_RECEPTION" | "A_L_ENCAISSEMENT";
  caInvoicesCurrentMillimes: bigint;
  caCreditNotesCurrentMillimes: bigint;
  caInvoicesPrevMillimes: bigint;
  caCreditNotesPrevMillimes: bigint;
  openInvoices: OpenInvoiceInput[];
  openBouncedPayments: OpenBouncedPaymentInput[];
  portfolioInProgressMillimes: bigint;
  portfolioInProgressCount: number;
  rsPendingMillimes: bigint;
  rsPendingCount: number;
  unbilledDeliveryNotesCount: number;
  unbilledDeliveryNotesMillimes: bigint;
  expiringQuotesCount: number;
  expiringQuotesMillimes: bigint;
  counts: {
    devis: number;
    commandes: number;
    bonsLivraison: number;
    factures: number;
    avoirs: number;
    reglements: number;
    portefeuille: number;
    certificatsRs: number;
  };
  recentActivities: Array<DocumentLinkItem & { sortDate: string; sortCreatedAt: number }>;
}

export interface Client360StatementRawData {
  exists: boolean;
  invoices: StatementInvoiceInput[];
  creditNotes: StatementCreditNoteInput[];
  payments: StatementPaymentInput[];
  openInvoices: OpenInvoiceInput[];
  openBouncedPayments: OpenBouncedPaymentInput[];
}

export interface Client360Repository {
  getDashboardRawData(params: {
    tenantId: string;
    clientId: string;
    dateFrom: Date;
    dateTo: Date;
    prevDateFrom: Date;
    prevDateTo: Date;
    expiringCutoffDate: Date;
  }): Promise<Client360DashboardRawData | null>;

  getStatementRawData(params: {
    tenantId: string;
    clientId: string;
  }): Promise<Client360StatementRawData>;
}

export class PrismaClient360Repository implements Client360Repository {
  constructor(private readonly prisma: PrismaClient) {}

  async getDashboardRawData(params: {
    tenantId: string;
    clientId: string;
    dateFrom: Date;
    dateTo: Date;
    prevDateFrom: Date;
    prevDateTo: Date;
    expiringCutoffDate: Date;
  }): Promise<Client360DashboardRawData | null> {
    const { tenantId, clientId, dateFrom, dateTo, prevDateFrom, prevDateTo, expiringCutoffDate } =
      params;

    const customer = await this.prisma.customer.findFirst({
      where: { tenant_id: tenantId, id: clientId },
      include: {
        categorie_client: {
          select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
        },
        secteur_zone: {
          select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
        }
      }
    });

    if (!customer) {
      return null;
    }

    const [
      encoursParam,
      caInvCurr,
      caCnCurr,
      caInvPrev,
      caCnPrev,
      openInvoicesRows,
      openBouncedRows,
      portfolioAgg,
      rsPendingAgg,
      unbilledBlAgg,
      expiringQuotesAgg,
      devisCount,
      commandesCount,
      blCount,
      facturesCount,
      avoirsCount,
      reglementsCount,
      portefeuilleCount,
      certificatsRsCount,
      recentQuotes,
      recentOrders,
      recentDeliveryNotes,
      recentInvoices,
      recentCreditNotes,
      recentPayments
    ] = await Promise.all([
      this.prisma.generalParameter.findFirst({
        where: { tenant_id: tenantId, code: "ENCOURS_LIBERATION_CHEQUE_TRAITE" },
        select: { valeur_string: true }
      }),
      // CA Net current period: validated invoices (including those later cancelled by credit note, since credit note subtracts)
      this.prisma.salesInvoice.aggregate({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut_facture: { in: ["VALIDEE", "ANNULEE_PAR_AVOIR"] },
          date_facture: { gte: dateFrom, lte: dateTo }
        },
        _sum: { montant_ht: true }
      }),
      this.prisma.salesCreditNote.aggregate({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut: "VALIDEE",
          date_avoir: { gte: dateFrom, lte: dateTo }
        },
        _sum: { montant_ht: true }
      }),
      // CA Net previous period (N-1)
      this.prisma.salesInvoice.aggregate({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut_facture: { in: ["VALIDEE", "ANNULEE_PAR_AVOIR"] },
          date_facture: { gte: prevDateFrom, lte: prevDateTo }
        },
        _sum: { montant_ht: true }
      }),
      this.prisma.salesCreditNote.aggregate({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut: "VALIDEE",
          date_avoir: { gte: prevDateFrom, lte: prevDateTo }
        },
        _sum: { montant_ht: true }
      }),
      // Open invoices (validated, reliquat_tnd > 0) with schedule
      this.prisma.salesInvoice.findMany({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut_facture: "VALIDEE",
          reliquat_tnd: { gt: 0 }
        },
        select: {
          id: true,
          date_facture: true,
          date_echeance: true,
          reliquat_tnd: true,
          echeancier: {
            select: {
              date_echeance: true,
              montant_tnd: true,
              montant_regle_tnd: true,
              statut: true
            }
          }
        }
      }),
      // Open bounced pieces (IMPAYE, reliquat_impaye_tnd > 0)
      this.prisma.customerPayment.findMany({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut: "IMPAYE",
          reliquat_impaye_tnd: { gt: 0 }
        },
        select: {
          id: true,
          date_reglement: true,
          date_echeance_piece: true,
          date_rejet: true,
          reliquat_impaye_tnd: true
        }
      }),
      // Portfolio in progress (EN_PORTEFEUILLE + REMIS_EN_BANQUE)
      this.prisma.customerPayment.aggregate({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          mode_reglement: { in: ["CHEQUE", "EFFET_TRAITE"] },
          statut: { in: ["EN_PORTEFEUILLE", "REMIS_EN_BANQUE"] }
        },
        _sum: { montant_encaisse_tnd: true },
        _count: { id: true }
      }),
      // RS pending certificates (EN_ATTENTE only, never ANNULE)
      this.prisma.withholdingTax.aggregate({
        where: {
          tenant_id: tenantId,
          statut_certificat: "EN_ATTENTE",
          reglement: {
            tenant_id: tenantId,
            client_id: clientId,
            statut: { notIn: ["ANNULE", "BROUILLON"] }
          }
        },
        _sum: { montant_rs_tnd: true },
        _count: { id: true }
      }),
      // Unbilled delivery notes (VALIDE or FACTURE_PARTIELLEMENT)
      this.prisma.deliveryNote.aggregate({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut: { in: ["VALIDE", "FACTURE_PARTIELLEMENT"] }
        },
        _sum: { montant_ttc: true },
        _count: { id: true }
      }),
      // Quotes expiring within 7 days (or already past expiration while still open)
      this.prisma.salesQuote.aggregate({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut: { in: ["EN_COURS", "EN_VALIDATION", "VALIDE"] },
          date_expiration: { lte: expiringCutoffDate }
        },
        _sum: { total_ttc: true },
        _count: { id: true }
      }),
      // Tab counters
      this.prisma.salesQuote.count({ where: { tenant_id: tenantId, client_id: clientId } }),
      this.prisma.salesOrder.count({ where: { tenant_id: tenantId, client_id: clientId } }),
      this.prisma.deliveryNote.count({ where: { tenant_id: tenantId, client_id: clientId } }),
      this.prisma.salesInvoice.count({ where: { tenant_id: tenantId, client_id: clientId } }),
      this.prisma.salesCreditNote.count({ where: { tenant_id: tenantId, client_id: clientId } }),
      this.prisma.customerPayment.count({ where: { tenant_id: tenantId, client_id: clientId } }),
      this.prisma.customerPayment.count({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          mode_reglement: { in: ["CHEQUE", "EFFET_TRAITE"] }
        }
      }),
      this.prisma.withholdingTax.count({
        where: {
          tenant_id: tenantId,
          reglement: { tenant_id: tenantId, client_id: clientId }
        }
      }),
      // Recent activities (top 10 per type, merged & sliced to 10 in service)
      this.prisma.salesQuote.findMany({
        where: { tenant_id: tenantId, client_id: clientId },
        orderBy: [{ date_devis: "desc" }, { created_at: "desc" }],
        take: 10,
        select: { id: true, numero_devis: true, date_devis: true, statut: true, total_ttc: true, created_at: true }
      }),
      this.prisma.salesOrder.findMany({
        where: { tenant_id: tenantId, client_id: clientId },
        orderBy: [{ date_commande: "desc" }, { created_at: "desc" }],
        take: 10,
        select: { id: true, numero_commande: true, date_commande: true, statut: true, total_ttc: true, created_at: true }
      }),
      this.prisma.deliveryNote.findMany({
        where: { tenant_id: tenantId, client_id: clientId },
        orderBy: [{ date_livraison: "desc" }, { created_at: "desc" }],
        take: 10,
        select: { id: true, numero_bl: true, date_livraison: true, statut: true, montant_ttc: true, created_at: true }
      }),
      this.prisma.salesInvoice.findMany({
        where: { tenant_id: tenantId, client_id: clientId },
        orderBy: [{ date_facture: "desc" }, { created_at: "desc" }],
        take: 10,
        select: { id: true, reference_facture: true, date_facture: true, statut_facture: true, net_a_payer_ttc: true, created_at: true }
      }),
      this.prisma.salesCreditNote.findMany({
        where: { tenant_id: tenantId, client_id: clientId },
        orderBy: [{ date_avoir: "desc" }, { created_at: "desc" }],
        take: 10,
        select: { id: true, reference_avoir: true, date_avoir: true, statut: true, montant_ttc: true, created_at: true }
      }),
      this.prisma.customerPayment.findMany({
        where: { tenant_id: tenantId, client_id: clientId },
        orderBy: [{ date_reglement: "desc" }, { created_at: "desc" }],
        take: 10,
        select: {
          id: true,
          numero_reglement: true,
          date_reglement: true,
          statut: true,
          montant_total_tnd: true,
          mode_reglement: true,
          reference_piece: true,
          created_at: true
        }
      })
    ]);

    const encoursLiberationMode: "A_LA_RECEPTION" | "A_L_ENCAISSEMENT" =
      encoursParam?.valeur_string === "A_LA_RECEPTION" ? "A_LA_RECEPTION" : "A_L_ENCAISSEMENT";

    const openInvoices: OpenInvoiceInput[] = openInvoicesRows.map((inv) => ({
      id: inv.id,
      dateFacture: formatDateOnlyUtc(inv.date_facture),
      dateEcheance: formatDateOnlyUtc(inv.date_echeance),
      reliquatMillimes: decimalToMillimes(inv.reliquat_tnd),
      echeancier: inv.echeancier.map((s) => ({
        dateEcheance: formatDateOnlyUtc(s.date_echeance),
        montantMillimes: decimalToMillimes(s.montant_tnd),
        montantRegleMillimes: decimalToMillimes(s.montant_regle_tnd),
        statut: s.statut
      }))
    }));

    const openBouncedPayments: OpenBouncedPaymentInput[] = openBouncedRows.map((p) => ({
      id: p.id,
      dateReglement: formatDateOnlyUtc(p.date_reglement),
      dateEcheancePiece: p.date_echeance_piece ? formatDateOnlyUtc(p.date_echeance_piece) : null,
      dateRejet: p.date_rejet ? formatDateOnlyUtc(p.date_rejet) : null,
      reliquatImpayeMillimes: decimalToMillimes(p.reliquat_impaye_tnd)
    }));

    const recentActivities: Client360DashboardRawData["recentActivities"] = [
      ...recentQuotes.map((q) => ({
        docType: "QUOTE" as const,
        id: q.id,
        numero: q.numero_devis,
        date: formatDateOnlyUtc(q.date_devis),
        statut: q.statut,
        montantTnd: q.total_ttc.toFixed(3),
        sortDate: formatDateOnlyUtc(q.date_devis),
        sortCreatedAt: q.created_at.getTime()
      })),
      ...recentOrders.map((o) => ({
        docType: "ORDER" as const,
        id: o.id,
        numero: o.numero_commande,
        date: formatDateOnlyUtc(o.date_commande),
        statut: o.statut,
        montantTnd: o.total_ttc.toFixed(3),
        sortDate: formatDateOnlyUtc(o.date_commande),
        sortCreatedAt: o.created_at.getTime()
      })),
      ...recentDeliveryNotes.map((d) => ({
        docType: "DELIVERY_NOTE" as const,
        id: d.id,
        numero: d.numero_bl,
        date: formatDateOnlyUtc(d.date_livraison),
        statut: d.statut,
        montantTnd: d.montant_ttc.toFixed(3),
        sortDate: formatDateOnlyUtc(d.date_livraison),
        sortCreatedAt: d.created_at.getTime()
      })),
      ...recentInvoices.map((i) => ({
        docType: "INVOICE" as const,
        id: i.id,
        numero: i.reference_facture,
        date: formatDateOnlyUtc(i.date_facture),
        statut: i.statut_facture,
        montantTnd: i.net_a_payer_ttc.toFixed(3),
        sortDate: formatDateOnlyUtc(i.date_facture),
        sortCreatedAt: i.created_at.getTime()
      })),
      ...recentCreditNotes.map((c) => ({
        docType: "CREDIT_NOTE" as const,
        id: c.id,
        numero: c.reference_avoir,
        date: formatDateOnlyUtc(c.date_avoir),
        statut: c.statut,
        montantTnd: c.montant_ttc.toFixed(3),
        sortDate: formatDateOnlyUtc(c.date_avoir),
        sortCreatedAt: c.created_at.getTime()
      })),
      ...recentPayments.map((p) => ({
        docType: "PAYMENT" as const,
        id: p.id,
        numero: p.numero_reglement,
        date: formatDateOnlyUtc(p.date_reglement),
        statut: p.statut,
        montantTnd: p.montant_total_tnd.toFixed(3),
        extra: {
          modePaiement: p.mode_reglement,
          numeroPiece: p.reference_piece
        },
        sortDate: formatDateOnlyUtc(p.date_reglement),
        sortCreatedAt: p.created_at.getTime()
      }))
    ];

    return {
      profile: {
        id: customer.id,
        code_client: customer.code_client,
        raison_sociale: customer.raison_sociale,
        matricule_fiscal: customer.matricule_fiscal,
        email_facturation: customer.email_facturation,
        telephone: customer.telephone,
        statut: customer.statut,
        niveau_risque: customer.niveau_risque,
        encours_autorise_tnd: customer.encours_autorise_tnd.toFixed(3),
        encours_consomme_tnd: customer.encours_consomme_tnd.toFixed(3),
        categorie_client: customer.categorie_client,
        secteur_zone: customer.secteur_zone
      },
      encoursLiberationMode,
      caInvoicesCurrentMillimes: decimalToMillimes(caInvCurr._sum.montant_ht),
      caCreditNotesCurrentMillimes: decimalToMillimes(caCnCurr._sum.montant_ht),
      caInvoicesPrevMillimes: decimalToMillimes(caInvPrev._sum.montant_ht),
      caCreditNotesPrevMillimes: decimalToMillimes(caCnPrev._sum.montant_ht),
      openInvoices,
      openBouncedPayments,
      portfolioInProgressMillimes: decimalToMillimes(portfolioAgg._sum.montant_encaisse_tnd),
      portfolioInProgressCount: portfolioAgg._count.id,
      rsPendingMillimes: decimalToMillimes(rsPendingAgg._sum.montant_rs_tnd),
      rsPendingCount: rsPendingAgg._count.id,
      unbilledDeliveryNotesCount: unbilledBlAgg._count.id,
      unbilledDeliveryNotesMillimes: decimalToMillimes(unbilledBlAgg._sum.montant_ttc),
      expiringQuotesCount: expiringQuotesAgg._count.id,
      expiringQuotesMillimes: decimalToMillimes(expiringQuotesAgg._sum.total_ttc),
      counts: {
        devis: devisCount,
        commandes: commandesCount,
        bonsLivraison: blCount,
        factures: facturesCount,
        avoirs: avoirsCount,
        reglements: reglementsCount,
        portefeuille: portefeuilleCount,
        certificatsRs: certificatsRsCount
      },
      recentActivities
    };
  }

  async getStatementRawData(params: {
    tenantId: string;
    clientId: string;
  }): Promise<Client360StatementRawData> {
    const { tenantId, clientId } = params;
    const customer = await this.prisma.customer.findFirst({
      where: { tenant_id: tenantId, id: clientId },
      select: { id: true }
    });
    if (!customer) {
      return {
        exists: false,
        invoices: [],
        creditNotes: [],
        payments: [],
        openInvoices: [],
        openBouncedPayments: []
      };
    }

    const [invoicesRows, creditNotesRows, paymentsRows] = await Promise.all([
      this.prisma.salesInvoice.findMany({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut_facture: { in: ["VALIDEE", "ANNULEE_PAR_AVOIR"] }
        },
        select: {
          id: true,
          reference_facture: true,
          date_facture: true,
          date_echeance: true,
          created_at: true,
          net_a_payer_ttc: true,
          reliquat_tnd: true,
          statut_facture: true
        }
      }),
      this.prisma.salesCreditNote.findMany({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut: "VALIDEE"
        },
        select: {
          id: true,
          reference_avoir: true,
          date_avoir: true,
          created_at: true,
          statut: true,
          type_avoir: true,
          factures: {
            select: { montant_impute_tnd: true }
          }
        }
      }),
      this.prisma.customerPayment.findMany({
        where: {
          tenant_id: tenantId,
          client_id: clientId,
          statut: { notIn: ["BROUILLON", "ANNULE"] }
        },
        select: {
          id: true,
          numero_reglement: true,
          date_reglement: true,
          date_echeance_piece: true,
          date_rejet: true,
          date_encaissement: true,
          created_at: true,
          mode_reglement: true,
          reference_piece: true,
          statut: true,
          nb_rejets: true,
          politique_impaye_appliquee: true,
          montant_encaisse_tnd: true,
          montant_rs_tnd: true,
          solde_non_lettre_tnd: true,
          reliquat_impaye_tnd: true,
          withholding_tax: {
            select: { statut_certificat: true }
          },
          allocations: {
            select: { statut: true, montant_impute_tnd: true }
          },
          regularizations_out: {
            where: { statut: "ACTIF" },
            select: { montant_impute_tnd: true }
          },
          regularizations_in: {
            where: { statut: "ACTIF" },
            select: { montant_impute_tnd: true }
          }
        }
      })
    ]);

    const invoices: StatementInvoiceInput[] = invoicesRows.map((inv) => ({
      id: inv.id,
      referenceFacture: inv.reference_facture,
      dateFacture: formatDateOnlyUtc(inv.date_facture),
      createdAt: inv.created_at,
      netAPayerMillimes: decimalToMillimes(inv.net_a_payer_ttc),
      statutFacture: inv.statut_facture
    }));

    const openInvoices: OpenInvoiceInput[] = invoicesRows
      .filter((inv) => inv.statut_facture === "VALIDEE" && decimalToMillimes(inv.reliquat_tnd) > 0n)
      .map((inv) => ({
        id: inv.id,
        dateFacture: formatDateOnlyUtc(inv.date_facture),
        dateEcheance: formatDateOnlyUtc(inv.date_echeance),
        reliquatMillimes: decimalToMillimes(inv.reliquat_tnd)
      }));

    const creditNotes: StatementCreditNoteInput[] = creditNotesRows.map((cn) => ({
      id: cn.id,
      referenceAvoir: cn.reference_avoir,
      dateAvoir: formatDateOnlyUtc(cn.date_avoir),
      createdAt: cn.created_at,
      montantImputeMillimes: cn.factures.reduce(
        (sum, f) => sum + decimalToMillimes(f.montant_impute_tnd),
        0n
      ),
      statut: cn.statut,
      typeAvoir: cn.type_avoir
    }));

    const payments: StatementPaymentInput[] = paymentsRows.map((p) => {
      let activeInvoiceAllocatedMillimes = 0n;
      let cancelledInvoiceAllocatedMillimes = 0n;
      for (const alloc of p.allocations) {
        const amt = decimalToMillimes(alloc.montant_impute_tnd);
        if (alloc.statut === "ACTIF") {
          activeInvoiceAllocatedMillimes += amt;
        } else {
          cancelledInvoiceAllocatedMillimes += amt;
        }
      }
      const activeRegularizationsOutMillimes = p.regularizations_out.reduce(
        (sum, r) => sum + decimalToMillimes(r.montant_impute_tnd),
        0n
      );
      const activeRegularizationsInMillimes = p.regularizations_in.reduce(
        (sum, r) => sum + decimalToMillimes(r.montant_impute_tnd),
        0n
      );

      return {
        id: p.id,
        numeroReglement: p.numero_reglement,
        dateReglement: formatDateOnlyUtc(p.date_reglement),
        dateRejet: p.date_rejet ? formatDateOnlyUtc(p.date_rejet) : null,
        dateEncaissement: p.date_encaissement ? formatDateOnlyUtc(p.date_encaissement) : null,
        createdAt: p.created_at,
        modeReglement: p.mode_reglement,
        referencePiece: p.reference_piece,
        statut: p.statut,
        nbRejets: p.nb_rejets,
        politiqueImpayeAppliquee: p.politique_impaye_appliquee,
        montantEncaisseMillimes: decimalToMillimes(p.montant_encaisse_tnd),
        montantRsMillimes: decimalToMillimes(p.montant_rs_tnd),
        soldeNonLettreMillimes: decimalToMillimes(p.solde_non_lettre_tnd),
        reliquatImpayeMillimes: decimalToMillimes(p.reliquat_impaye_tnd),
        withholdingCertStatus: p.withholding_tax?.statut_certificat ?? null,
        activeInvoiceAllocatedMillimes,
        cancelledInvoiceAllocatedMillimes,
        activeRegularizationsOutMillimes,
        activeRegularizationsInMillimes
      };
    });

    const openBouncedPayments: OpenBouncedPaymentInput[] = paymentsRows
      .filter((p) => p.statut === "IMPAYE" && decimalToMillimes(p.reliquat_impaye_tnd) > 0n)
      .map((p) => ({
        id: p.id,
        dateReglement: formatDateOnlyUtc(p.date_reglement),
        dateEcheancePiece: p.date_echeance_piece ? formatDateOnlyUtc(p.date_echeance_piece) : null,
        dateRejet: p.date_rejet ? formatDateOnlyUtc(p.date_rejet) : null,
        reliquatImpayeMillimes: decimalToMillimes(p.reliquat_impaye_tnd)
      }));

    return {
      exists: true,
      invoices,
      creditNotes,
      payments,
      openInvoices,
      openBouncedPayments
    };
  }
}
