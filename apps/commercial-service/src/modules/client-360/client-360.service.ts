import {
  buildCustomerStatement,
  computeCustomerReceivablesAndAging,
  computeCustomerRiskStatus,
  decimalToMillimes,
  formatDateOnlyUtc,
  millimesToTnd,
  type CustomerRiskBadgeStatus,
  type StatementLine
} from "../../lib/customer-receivables.js";
import type { DocumentLinkItem } from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import type { Client360Repository } from "./client-360.repository.js";
import type { Client360DashboardQuery, Client360StatementQuery } from "./client-360.schema.js";

const SALES_READ_PERMS = new Set([
  "sales:read",
  "quote:create",
  "quote:validate",
  "order:create",
  "sales.orders.read",
  "sales.orders.write",
  "delivery_note:create",
  "sales.delivery_notes.read",
  "sales.delivery_notes.write",
  "invoice:create",
  "invoice:validate",
  "sales.invoices.read",
  "sales.invoices.write",
  "credit_note:create",
  "sales.credit_notes.read",
  "sales.credit_notes.write"
]);

const TREASURY_READ_PERMS = new Set([
  "treasury:read",
  "payment:create",
  "payment:allocate",
  "payment:cancel",
  "payment:clear_bounce",
  "remittance:manage",
  "withholding_tax:cancel"
]);

function shiftYearIso(iso: string, deltaYears: number): string {
  const [yStr = "2026", mStr = "01", dStr = "01"] = iso.split("-");
  const y = Number(yStr) + deltaYears;
  const m = Number(mStr);
  const d = Number(dStr);
  // Clamp Feb 29 -> Feb 28 on non-leap years
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) {
    return `${y}-${mStr}-28`;
  }
  return `${y}-${mStr}-${dStr}`;
}

export interface Client360DashboardResponse {
  profil: {
    id: string;
    code: string;
    raisonSociale: string;
    matriculeFiscal: string;
    emailFacturation: string;
    telephone: string;
    statut: string;
    actif: boolean;
    niveauRisque: string;
    statutRisque: CustomerRiskBadgeStatus;
    categorieClient: {
      id: string;
      code: string;
      libelleFr: string;
      libelleAr: string | null;
    };
    entite: {
      id: string;
      code: string;
      libelleFr: string;
      libelleAr: string | null;
    };
  };
  periode: {
    dateFrom: string;
    dateTo: string;
    previousDateFrom: string;
    previousDateTo: string;
  };
  kpis: {
    caNetPeriodeTnd: string | null;
    caNetPeriodePrecedenteTnd: string | null;
    caVariationPct: string | null;
    creanceOuverteTnd: string;
    echuEnRetardTnd: string;
    dontImpayesTnd: string;
    portefeuilleEnCoursTnd: string | null;
    nbPiecesPortefeuille: number | null;
    plafondCreditTnd: string;
    encoursConsommeTnd: string;
    encoursDisponibleTnd: string;
    tauxUtilisationPlafond: number;
    encoursLiberationMode: "A_LA_RECEPTION" | "A_L_ENCAISSEMENT";
    rsEnAttenteTnd: string | null;
    nbCertificatsRsEnAttente: number | null;
  };
  compteurs: {
    devis: number | null;
    commandes: number | null;
    bonsLivraison: number | null;
    factures: number | null;
    avoirs: number | null;
    reglements: number | null;
    portefeuille: number | null;
    certificatsRs: number | null;
  };
  alertes: {
    impayesOuverts: { nb: number; montantTnd: string };
    blNonFactures: { nb: number; montantEstimeTnd: string };
    devisExpirantBientot: { nb: number; montantTnd: string };
    certificatsRsEnAttente: { nb: number; montantTnd: string };
    alertePlafond: { active: boolean; ratioPct: number; niveau: "NONE" | "WARNING" | "CRITICAL" };
  };
  balanceAgee: {
    nonEchuTnd: string;
    j0_30Tnd: string;
    j31_60Tnd: string;
    j61_90Tnd: string;
    plus90Tnd: string;
    totalTnd: string;
    tranches: {
      nonEchu: { montantTnd: string; count: number };
      j0_30: { montantTnd: string; count: number };
      j31_60: { montantTnd: string; count: number };
      j61_90: { montantTnd: string; count: number };
      plus90: { montantTnd: string; count: number };
    };
  };
  activiteRecente: DocumentLinkItem[];
  permissionsScope: {
    sales: boolean;
    treasury: boolean;
  };
}

export interface Client360StatementResponse {
  clientId: string;
  dateFrom: string | null;
  dateTo: string | null;
  soldeInitialTnd: string;
  totalDebitTnd: string;
  totalCreditTnd: string;
  soldeFinalTnd: string;
  creanceOuverteActuelleTnd: string;
  avancesNonLettreesTnd: string;
  isReconciled: boolean;
  lignes: StatementLine[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export class Client360Service {
  constructor(private readonly repository: Client360Repository) {}

  async getDashboard(
    ctx: TenantContext,
    clientId: string,
    query: Client360DashboardQuery,
    userPermissions?: readonly string[]
  ): Promise<Client360DashboardResponse> {
    const now = new Date();
    const currentYear = now.getUTCFullYear();
    const todayIso = formatDateOnlyUtc(now);

    const dateFromIso = query.dateFrom ?? query.date_from ?? `${currentYear}-01-01`;
    const dateToIso = query.dateTo ?? query.date_to ?? `${currentYear}-12-31`;

    if (dateFromIso > dateToIso) {
      throw new AppError(400, "VALIDATION_ERROR", "La date de début doit être antérieure ou égale à la date de fin");
    }

    const prevDateFromIso = shiftYearIso(dateFromIso, -1);
    const prevDateToIso = shiftYearIso(dateToIso, -1);

    const expiringCutoff = new Date(`${todayIso}T00:00:00.000Z`);
    expiringCutoff.setUTCDate(expiringCutoff.getUTCDate() + 7);

    const raw = await this.repository.getDashboardRawData({
      tenantId: ctx.tenantId,
      clientId,
      dateFrom: new Date(`${dateFromIso}T00:00:00.000Z`),
      dateTo: new Date(`${dateToIso}T00:00:00.000Z`),
      prevDateFrom: new Date(`${prevDateFromIso}T00:00:00.000Z`),
      prevDateTo: new Date(`${prevDateToIso}T00:00:00.000Z`),
      expiringCutoffDate: expiringCutoff
    });

    if (!raw) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    // Defense-in-depth RBAC scoping when x-user-permissions header is propagated by api-gateway
    const canSeeSales =
      userPermissions === undefined || userPermissions.some((p) => SALES_READ_PERMS.has(p));
    const canSeeTreasury =
      userPermissions === undefined || userPermissions.some((p) => TREASURY_READ_PERMS.has(p));

    const receivables = computeCustomerReceivablesAndAging(
      raw.openInvoices,
      raw.openBouncedPayments,
      todayIso
    );

    const plafondMillimes = decimalToMillimes(raw.profile.encours_autorise_tnd);
    const encoursConsommeMillimes = decimalToMillimes(raw.profile.encours_consomme_tnd);
    const encoursDisponibleMillimes =
      plafondMillimes > encoursConsommeMillimes ? plafondMillimes - encoursConsommeMillimes : 0n;

    const risk = computeCustomerRiskStatus({
      customerStatut: raw.profile.statut,
      impayesOuvertsMillimes: receivables.impayesOuvertsMillimes,
      echuEnRetardMillimes: receivables.echuEnRetardMillimes,
      encoursConsommeMillimes,
      plafondCreditMillimes: plafondMillimes
    });

    const caNetCurrent = raw.caInvoicesCurrentMillimes - raw.caCreditNotesCurrentMillimes;
    const caNetPrev = raw.caInvoicesPrevMillimes - raw.caCreditNotesPrevMillimes;
    let caVariationPct: string | null = null;
    if (caNetPrev > 0n) {
      const diffBps = ((caNetCurrent - caNetPrev) * 10000n) / caNetPrev;
      const sign = diffBps > 0n ? "+" : "";
      caVariationPct = `${sign}${(Number(diffBps) / 100).toFixed(2)}`;
    }

    const filteredActivities = raw.recentActivities
      .filter((item) => {
        if (item.docType === "PAYMENT" || item.docType === "REMITTANCE") return canSeeTreasury;
        return canSeeSales;
      })
      .sort((a, b) => {
        const dCmp = b.sortDate.localeCompare(a.sortDate);
        if (dCmp !== 0) return dCmp;
        return b.sortCreatedAt - a.sortCreatedAt;
      })
      .slice(0, 10)
      .map(({ sortDate: _sd, sortCreatedAt: _sc, ...linkItem }) => linkItem);

    return {
      profil: {
        id: raw.profile.id,
        code: raw.profile.code_client,
        raisonSociale: raw.profile.raison_sociale,
        matriculeFiscal: raw.profile.matricule_fiscal,
        emailFacturation: raw.profile.email_facturation,
        telephone: raw.profile.telephone,
        statut: raw.profile.statut,
        actif: raw.profile.statut === "ACTIF",
        niveauRisque: raw.profile.niveau_risque,
        statutRisque: risk.statutRisque,
        categorieClient: {
          id: raw.profile.categorie_client.id,
          code: raw.profile.categorie_client.code,
          libelleFr: raw.profile.categorie_client.libelle_fr,
          libelleAr: raw.profile.categorie_client.libelle_ar
        },
        entite: {
          id: raw.profile.secteur_zone.id,
          code: raw.profile.secteur_zone.code,
          libelleFr: raw.profile.secteur_zone.libelle_fr,
          libelleAr: raw.profile.secteur_zone.libelle_ar
        }
      },
      periode: {
        dateFrom: dateFromIso,
        dateTo: dateToIso,
        previousDateFrom: prevDateFromIso,
        previousDateTo: prevDateToIso
      },
      kpis: {
        caNetPeriodeTnd: canSeeSales ? millimesToTnd(caNetCurrent) : null,
        caNetPeriodePrecedenteTnd: canSeeSales ? millimesToTnd(caNetPrev) : null,
        caVariationPct: canSeeSales ? caVariationPct : null,
        creanceOuverteTnd: receivables.creanceOuverteTnd,
        echuEnRetardTnd: receivables.echuEnRetardTnd,
        dontImpayesTnd: receivables.impayesOuvertsTnd,
        portefeuilleEnCoursTnd: canSeeTreasury
          ? millimesToTnd(raw.portfolioInProgressMillimes)
          : null,
        nbPiecesPortefeuille: canSeeTreasury ? raw.portfolioInProgressCount : null,
        plafondCreditTnd: millimesToTnd(plafondMillimes),
        encoursConsommeTnd: millimesToTnd(encoursConsommeMillimes),
        encoursDisponibleTnd: millimesToTnd(encoursDisponibleMillimes),
        tauxUtilisationPlafond: risk.tauxUtilisationPlafond,
        encoursLiberationMode: raw.encoursLiberationMode,
        rsEnAttenteTnd: canSeeTreasury ? millimesToTnd(raw.rsPendingMillimes) : null,
        nbCertificatsRsEnAttente: canSeeTreasury ? raw.rsPendingCount : null
      },
      compteurs: {
        devis: canSeeSales ? raw.counts.devis : null,
        commandes: canSeeSales ? raw.counts.commandes : null,
        bonsLivraison: canSeeSales ? raw.counts.bonsLivraison : null,
        factures: canSeeSales ? raw.counts.factures : null,
        avoirs: canSeeSales ? raw.counts.avoirs : null,
        reglements: canSeeTreasury ? raw.counts.reglements : null,
        portefeuille: canSeeTreasury ? raw.counts.portefeuille : null,
        certificatsRs: canSeeTreasury ? raw.counts.certificatsRs : null
      },
      alertes: {
        impayesOuverts: canSeeTreasury
          ? { nb: receivables.impayesOuvertsCount, montantTnd: receivables.impayesOuvertsTnd }
          : { nb: 0, montantTnd: "0.000" },
        blNonFactures: canSeeSales
          ? {
              nb: raw.unbilledDeliveryNotesCount,
              montantEstimeTnd: millimesToTnd(raw.unbilledDeliveryNotesMillimes)
            }
          : { nb: 0, montantEstimeTnd: "0.000" },
        devisExpirantBientot: canSeeSales
          ? { nb: raw.expiringQuotesCount, montantTnd: millimesToTnd(raw.expiringQuotesMillimes) }
          : { nb: 0, montantTnd: "0.000" },
        certificatsRsEnAttente: canSeeTreasury
          ? { nb: raw.rsPendingCount, montantTnd: millimesToTnd(raw.rsPendingMillimes) }
          : { nb: 0, montantTnd: "0.000" },
        alertePlafond: {
          active: risk.alertePlafondNiveau !== "NONE",
          ratioPct: risk.tauxUtilisationPlafond,
          niveau: risk.alertePlafondNiveau
        }
      },
      balanceAgee: {
        nonEchuTnd: receivables.nonEchuTnd,
        j0_30Tnd: receivables.j0_30Tnd,
        j31_60Tnd: receivables.j31_60Tnd,
        j61_90Tnd: receivables.j61_90Tnd,
        plus90Tnd: receivables.plus90Tnd,
        totalTnd: receivables.creanceOuverteTnd,
        tranches: {
          nonEchu: {
            montantTnd: receivables.tranches.nonEchu.montantTnd,
            count: receivables.tranches.nonEchu.count
          },
          j0_30: {
            montantTnd: receivables.tranches.j0_30.montantTnd,
            count: receivables.tranches.j0_30.count
          },
          j31_60: {
            montantTnd: receivables.tranches.j31_60.montantTnd,
            count: receivables.tranches.j31_60.count
          },
          j61_90: {
            montantTnd: receivables.tranches.j61_90.montantTnd,
            count: receivables.tranches.j61_90.count
          },
          plus90: {
            montantTnd: receivables.tranches.plus90.montantTnd,
            count: receivables.tranches.plus90.count
          }
        }
      },
      activiteRecente: filteredActivities,
      permissionsScope: {
        sales: canSeeSales,
        treasury: canSeeTreasury
      }
    };
  }

  async getStatement(
    ctx: TenantContext,
    clientId: string,
    query: Client360StatementQuery
  ): Promise<Client360StatementResponse> {
    const dateFrom = query.dateFrom ?? query.date_from;
    const dateTo = query.dateTo ?? query.date_to;

    if (dateFrom && dateTo && dateFrom > dateTo) {
      throw new AppError(400, "VALIDATION_ERROR", "La date de début doit être antérieure ou égale à la date de fin");
    }

    const raw = await this.repository.getStatementRawData({
      tenantId: ctx.tenantId,
      clientId
    });

    if (!raw.exists) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const todayIso = formatDateOnlyUtc(new Date());
    const receivables = computeCustomerReceivablesAndAging(
      raw.openInvoices,
      raw.openBouncedPayments,
      todayIso
    );

    const statement = buildCustomerStatement({
      invoices: raw.invoices,
      creditNotes: raw.creditNotes,
      payments: raw.payments,
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {})
    });

    const total = statement.allLines.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const start = (query.page - 1) * query.limit;
    const paginatedLines = statement.allLines.slice(start, start + query.limit);

    return {
      clientId,
      dateFrom: dateFrom ?? null,
      dateTo: dateTo ?? null,
      soldeInitialTnd: statement.soldeInitialTnd,
      totalDebitTnd: statement.totalDebitTnd,
      totalCreditTnd: statement.totalCreditTnd,
      soldeFinalTnd: statement.soldeFinalTnd,
      creanceOuverteActuelleTnd: receivables.creanceOuverteTnd,
      avancesNonLettreesTnd: statement.avancesNonLettreesTnd,
      isReconciled: statement.soldeFinalTnd === receivables.creanceOuverteTnd,
      lignes: paginatedLines,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages
      }
    };
  }
}
