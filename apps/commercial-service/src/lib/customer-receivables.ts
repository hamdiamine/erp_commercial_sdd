import type { DocumentLinkType } from "./document-links.js";

/**
 * Pure, reusable Tunisian millimes (TND Decimal(15,3)) receivables, aging balance,
 * risk status, and customer statement calculation helpers.
 * Designed to be shared across `client-360`, `05-dunning-recovery`, and `06-dashboard-reporting`.
 */

export function decimalToMillimes(value: string | { toFixed: (digits?: number) => string } | null | undefined): bigint {
  if (value === null || value === undefined) return 0n;
  const raw = typeof value === "string" ? value.trim() : value.toFixed(3);
  if (!raw) return 0n;
  const negative = raw.startsWith("-");
  const clean = negative ? raw.slice(1) : raw;
  const [intPart = "0", fracPart = ""] = clean.split(".");
  const padded = fracPart.padEnd(3, "0").slice(0, 3);
  const abs = BigInt(intPart || "0") * 1000n + BigInt(padded || "0");
  return negative ? -abs : abs;
}

export function millimesToTnd(millimes: bigint): string {
  const negative = millimes < 0n;
  const abs = negative ? -millimes : millimes;
  const intPart = abs / 1000n;
  const fracPart = abs % 1000n;
  return `${negative ? "-" : ""}${intPart.toString()}.${fracPart.toString().padStart(3, "0")}`;
}

export function formatDateOnlyUtc(date: Date | string): string {
  if (typeof date === "string") return date.slice(0, 10);
  return date.toISOString().slice(0, 10);
}

/**
 * Computes whole-day difference: referenceDate - dueDate.
 * Positive => overdue by N days; <= 0 => not yet due.
 */
export function diffDaysUtc(referenceDateIso: string, dueDateIso: string): number {
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00.000Z`);
  const dueMs = Date.parse(`${dueDateIso.slice(0, 10)}T00:00:00.000Z`);
  return Math.floor((refMs - dueMs) / 86_400_000);
}

export interface OpenInvoiceScheduleInput {
  dateEcheance: string;
  montantMillimes: bigint;
  montantRegleMillimes: bigint;
  statut: string;
}

export interface OpenInvoiceInput {
  id: string;
  dateFacture: string;
  dateEcheance: string;
  reliquatMillimes: bigint;
  echeancier?: OpenInvoiceScheduleInput[];
}

export interface OpenBouncedPaymentInput {
  id: string;
  dateReglement: string;
  dateEcheancePiece: string | null;
  dateRejet: string | null;
  reliquatImpayeMillimes: bigint;
}

export interface AgingBucket {
  montantTnd: string;
  montantMillimes: bigint;
  count: number;
}

export interface CustomerReceivablesAndAgingResult {
  creanceOuverteMillimes: bigint;
  creanceOuverteTnd: string;
  facturesOuvertesMillimes: bigint;
  facturesOuvertesTnd: string;
  impayesOuvertsMillimes: bigint;
  impayesOuvertsTnd: string;
  impayesOuvertsCount: number;
  echuEnRetardMillimes: bigint;
  echuEnRetardTnd: string;
  nonEchuTnd: string;
  j0_30Tnd: string;
  j31_60Tnd: string;
  j61_90Tnd: string;
  plus90Tnd: string;
  tranches: {
    nonEchu: AgingBucket;
    j0_30: AgingBucket;
    j31_60: AgingBucket;
    j61_90: AgingBucket;
    plus90: AgingBucket;
  };
}

type BucketKey = "nonEchu" | "j0_30" | "j31_60" | "j61_90" | "plus90";

function pickBucket(daysOverdue: number): BucketKey {
  if (daysOverdue <= 0) return "nonEchu";
  if (daysOverdue <= 30) return "j0_30";
  if (daysOverdue <= 60) return "j31_60";
  if (daysOverdue <= 90) return "j61_90";
  return "plus90";
}

/**
 * Single source of truth for open customer receivables & 5-bucket aging balance.
 * Invariant: creanceOuverte = SUM(facture.reliquat_tnd) + SUM(reglement.reliquat_impaye_tnd)
 *            and nonEchu + j0_30 + j31_60 + j61_90 + plus90 === creanceOuverte.
 */
export function computeCustomerReceivablesAndAging(
  openInvoices: readonly OpenInvoiceInput[],
  openBouncedPayments: readonly OpenBouncedPaymentInput[],
  referenceDateIso: string
): CustomerReceivablesAndAgingResult {
  const sums: Record<BucketKey, bigint> = {
    nonEchu: 0n,
    j0_30: 0n,
    j31_60: 0n,
    j61_90: 0n,
    plus90: 0n
  };
  const counts: Record<BucketKey, number> = {
    nonEchu: 0,
    j0_30: 0,
    j31_60: 0,
    j61_90: 0,
    plus90: 0
  };

  let facturesOuvertesMillimes = 0n;
  for (const inv of openInvoices) {
    if (inv.reliquatMillimes <= 0n) continue;
    facturesOuvertesMillimes += inv.reliquatMillimes;

    const activeSchedules = (inv.echeancier ?? []).filter(
      (s) => s.statut !== "ANNULEE" && s.montantMillimes > s.montantRegleMillimes
    );

    if (activeSchedules.length > 0) {
      // Allocate invoice reliquat across open schedule slices (oldest due date first)
      // so the sum across buckets ALWAYS reconciles strictly to inv.reliquatMillimes.
      const sorted = [...activeSchedules].sort((a, b) =>
        a.dateEcheance.localeCompare(b.dateEcheance)
      );
      let remaining = inv.reliquatMillimes;
      const touchedBuckets = new Set<BucketKey>();

      for (let i = 0; i < sorted.length && remaining > 0n; i += 1) {
        const slice = sorted[i]!;
        const sliceOpen = slice.montantMillimes - slice.montantRegleMillimes;
        const isLast = i === sorted.length - 1;
        const allocated = isLast ? remaining : sliceOpen < remaining ? sliceOpen : remaining;
        if (allocated <= 0n) continue;
        const bucket = pickBucket(diffDaysUtc(referenceDateIso, slice.dateEcheance));
        sums[bucket] += allocated;
        touchedBuckets.add(bucket);
        remaining -= allocated;
      }

      if (remaining > 0n) {
        const fallbackDue = inv.dateEcheance || inv.dateFacture;
        const bucket = pickBucket(diffDaysUtc(referenceDateIso, fallbackDue));
        sums[bucket] += remaining;
        touchedBuckets.add(bucket);
      }

      for (const b of touchedBuckets) {
        counts[b] += 1;
      }
    } else {
      const dueDate = inv.dateEcheance || inv.dateFacture;
      const bucket = pickBucket(diffDaysUtc(referenceDateIso, dueDate));
      sums[bucket] += inv.reliquatMillimes;
      counts[bucket] += 1;
    }
  }

  let impayesOuvertsMillimes = 0n;
  let impayesOuvertsCount = 0;
  for (const bp of openBouncedPayments) {
    if (bp.reliquatImpayeMillimes <= 0n) continue;
    impayesOuvertsMillimes += bp.reliquatImpayeMillimes;
    impayesOuvertsCount += 1;
    const dueDate = bp.dateRejet ?? bp.dateEcheancePiece ?? bp.dateReglement;
    const bucket = pickBucket(diffDaysUtc(referenceDateIso, dueDate));
    sums[bucket] += bp.reliquatImpayeMillimes;
    counts[bucket] += 1;
  }

  const creanceOuverteMillimes = facturesOuvertesMillimes + impayesOuvertsMillimes;
  const echuEnRetardMillimes = sums.j0_30 + sums.j31_60 + sums.j61_90 + sums.plus90;

  return {
    creanceOuverteMillimes,
    creanceOuverteTnd: millimesToTnd(creanceOuverteMillimes),
    facturesOuvertesMillimes,
    facturesOuvertesTnd: millimesToTnd(facturesOuvertesMillimes),
    impayesOuvertsMillimes,
    impayesOuvertsTnd: millimesToTnd(impayesOuvertsMillimes),
    impayesOuvertsCount,
    echuEnRetardMillimes,
    echuEnRetardTnd: millimesToTnd(echuEnRetardMillimes),
    nonEchuTnd: millimesToTnd(sums.nonEchu),
    j0_30Tnd: millimesToTnd(sums.j0_30),
    j31_60Tnd: millimesToTnd(sums.j31_60),
    j61_90Tnd: millimesToTnd(sums.j61_90),
    plus90Tnd: millimesToTnd(sums.plus90),
    tranches: {
      nonEchu: { montantTnd: millimesToTnd(sums.nonEchu), montantMillimes: sums.nonEchu, count: counts.nonEchu },
      j0_30: { montantTnd: millimesToTnd(sums.j0_30), montantMillimes: sums.j0_30, count: counts.j0_30 },
      j31_60: { montantTnd: millimesToTnd(sums.j31_60), montantMillimes: sums.j31_60, count: counts.j31_60 },
      j61_90: { montantTnd: millimesToTnd(sums.j61_90), montantMillimes: sums.j61_90, count: counts.j61_90 },
      plus90: { montantTnd: millimesToTnd(sums.plus90), montantMillimes: sums.plus90, count: counts.plus90 }
    }
  };
}

export type CustomerRiskBadgeStatus =
  | "SAIN"
  | "SURVEILLANCE"
  | "PLAFOND_ATTEINT"
  | "IMPAYES_ACTIFS";

export function computeCreditUtilizationRatioPct(
  encoursConsommeMillimes: bigint,
  plafondCreditMillimes: bigint
): number {
  if (plafondCreditMillimes <= 0n) return 0;
  // Exact 1-decimal percentage via bigint
  const scaled = (encoursConsommeMillimes * 1000n) / plafondCreditMillimes;
  return Number(scaled) / 10;
}

export function computeCustomerRiskStatus(params: {
  customerStatut: string;
  impayesOuvertsMillimes: bigint;
  echuEnRetardMillimes: bigint;
  encoursConsommeMillimes: bigint;
  plafondCreditMillimes: bigint;
}): {
  statutRisque: CustomerRiskBadgeStatus;
  tauxUtilisationPlafond: number;
  alertePlafondNiveau: "NONE" | "WARNING" | "CRITICAL";
} {
  const ratioPct = computeCreditUtilizationRatioPct(
    params.encoursConsommeMillimes,
    params.plafondCreditMillimes
  );

  let alertePlafondNiveau: "NONE" | "WARNING" | "CRITICAL" = "NONE";
  if (params.plafondCreditMillimes > 0n) {
    if (params.encoursConsommeMillimes > params.plafondCreditMillimes) {
      alertePlafondNiveau = "CRITICAL";
    } else if (ratioPct >= 85) {
      alertePlafondNiveau = "WARNING";
    }
  }

  let statutRisque: CustomerRiskBadgeStatus = "SAIN";
  if (
    params.impayesOuvertsMillimes > 0n ||
    params.customerStatut === "CONTENTIEUX" ||
    params.customerStatut === "BLOQUE_RECOUVREMENT"
  ) {
    statutRisque = "IMPAYES_ACTIFS";
  } else if (alertePlafondNiveau === "CRITICAL") {
    statutRisque = "PLAFOND_ATTEINT";
  } else if (alertePlafondNiveau === "WARNING" || params.echuEnRetardMillimes > 0n) {
    statutRisque = "SURVEILLANCE";
  }

  return {
    statutRisque,
    tauxUtilisationPlafond: ratioPct,
    alertePlafondNiveau
  };
}

// ============================================================================
// Customer Account Statement (Extrait de compte) — Pure Ledger Builder
// ============================================================================

export type StatementMovementType =
  | "FACTURE"
  | "AVOIR"
  | "REGLEMENT"
  | "REGULARISATION_IMPAYE"
  | "REJET_IMPAYE"
  | "ENCAISSEMENT_REPRESENTATION";

export interface StatementInvoiceInput {
  id: string;
  referenceFacture: string;
  dateFacture: string;
  createdAt: Date;
  netAPayerMillimes: bigint;
  statutFacture: string;
}

export interface StatementCreditNoteInput {
  id: string;
  referenceAvoir: string;
  dateAvoir: string;
  createdAt: Date;
  montantImputeMillimes: bigint;
  statut: string;
  typeAvoir: string;
}

export interface StatementPaymentInput {
  id: string;
  numeroReglement: string;
  dateReglement: string;
  dateRejet: string | null;
  dateEncaissement: string | null;
  createdAt: Date;
  modeReglement: string;
  referencePiece: string | null;
  statut: string;
  nbRejets: number;
  politiqueImpayeAppliquee: "SUIVI_PIECE" | "REOUVERTURE_FACTURE" | null;
  montantEncaisseMillimes: bigint;
  montantRsMillimes: bigint;
  soldeNonLettreMillimes: bigint;
  reliquatImpayeMillimes: bigint;
  withholdingCertStatus: "EN_ATTENTE" | "RECU" | "ANNULE" | null;
  activeInvoiceAllocatedMillimes: bigint;
  cancelledInvoiceAllocatedMillimes: bigint;
  activeRegularizationsOutMillimes: bigint;
  activeRegularizationsInMillimes: bigint;
}

export interface StatementLine {
  id: string;
  docType: DocumentLinkType;
  docId: string;
  numero: string;
  date: string;
  typeMouvement: StatementMovementType;
  libelle: string;
  statut: string;
  note: string | null;
  debitTnd: string;
  creditTnd: string;
  soldeProgressifTnd: string;
}

interface RawLedgerEntry {
  id: string;
  docType: DocumentLinkType;
  docId: string;
  numero: string;
  date: string;
  sortOrder: number;
  createdAtMs: number;
  typeMouvement: StatementMovementType;
  libelle: string;
  statut: string;
  note: string | null;
  debitMillimes: bigint;
  creditMillimes: bigint;
}

export interface BuildCustomerStatementResult {
  soldeInitialTnd: string;
  totalDebitTnd: string;
  totalCreditTnd: string;
  soldeFinalTnd: string;
  avancesNonLettreesTnd: string;
  allLines: StatementLine[];
}

/**
 * Builds the chronological customer statement with exact algebraic reconciliation:
 * Without dateTo cutoff, soldeFinalTnd === SUM(com_facture.reliquat_tnd) + SUM(com_reglement.reliquat_impaye_tnd).
 * Zero double counting on regularizations, bounces (SUIVI_PIECE & REOUVERTURE_FACTURE), and RS statuses.
 */
export function buildCustomerStatement(params: {
  invoices: readonly StatementInvoiceInput[];
  creditNotes: readonly StatementCreditNoteInput[];
  payments: readonly StatementPaymentInput[];
  dateFrom?: string;
  dateTo?: string;
}): BuildCustomerStatementResult {
  const entries: RawLedgerEntry[] = [];

  for (const inv of params.invoices) {
    if (inv.netAPayerMillimes <= 0n) continue;
    entries.push({
      id: `inv-${inv.id}`,
      docType: "INVOICE",
      docId: inv.id,
      numero: inv.referenceFacture,
      date: inv.dateFacture,
      sortOrder: 1,
      createdAtMs: inv.createdAt.getTime(),
      typeMouvement: "FACTURE",
      libelle: `Facture ${inv.referenceFacture}`,
      statut: inv.statutFacture,
      note: null,
      debitMillimes: inv.netAPayerMillimes,
      creditMillimes: 0n
    });
  }

  for (const cn of params.creditNotes) {
    if (cn.montantImputeMillimes <= 0n) continue;
    entries.push({
      id: `cn-${cn.id}`,
      docType: "CREDIT_NOTE",
      docId: cn.id,
      numero: cn.referenceAvoir,
      date: cn.dateAvoir,
      sortOrder: 2,
      createdAtMs: cn.createdAt.getTime(),
      typeMouvement: "AVOIR",
      libelle: `Avoir ${cn.referenceAvoir}`,
      statut: cn.statut,
      note: cn.typeAvoir === "FULL" ? "Avoir total" : "Avoir partiel",
      debitMillimes: 0n,
      creditMillimes: cn.montantImputeMillimes
    });
  }

  let avancesNonLettreesMillimes = 0n;

  for (const p of params.payments) {
    if (p.statut === "BROUILLON" || p.statut === "ANNULE") continue;

    if (p.soldeNonLettreMillimes > 0n && p.statut !== "IMPAYE") {
      avancesNonLettreesMillimes += p.soldeNonLettreMillimes;
    }

    const pieceInfo = p.referencePiece ? `${p.modeReglement} #${p.referencePiece}` : p.modeReglement;
    const rsNote =
      p.montantRsMillimes > 0n
        ? `RS ${millimesToTnd(p.montantRsMillimes)} TND (${p.withholdingCertStatus ?? "EN_ATTENTE"})`
        : null;

    if (p.nbRejets === 0) {
      // Normal (non-bounced) payment
      if (p.activeInvoiceAllocatedMillimes > 0n) {
        entries.push({
          id: `pay-inv-${p.id}`,
          docType: "PAYMENT",
          docId: p.id,
          numero: p.numeroReglement,
          date: p.dateReglement,
          sortOrder: 3,
          createdAtMs: p.createdAt.getTime(),
          typeMouvement: "REGLEMENT",
          libelle: `Règlement ${pieceInfo}`,
          statut: p.statut,
          note: rsNote,
          debitMillimes: 0n,
          creditMillimes: p.activeInvoiceAllocatedMillimes
        });
      }
      if (p.activeRegularizationsOutMillimes > 0n) {
        entries.push({
          id: `pay-reg-${p.id}`,
          docType: "PAYMENT",
          docId: p.id,
          numero: p.numeroReglement,
          date: p.dateReglement,
          sortOrder: 4,
          createdAtMs: p.createdAt.getTime(),
          typeMouvement: "REGULARISATION_IMPAYE",
          libelle: `Régularisation impayé (${pieceInfo})`,
          statut: p.statut,
          note: null,
          debitMillimes: 0n,
          creditMillimes: p.activeRegularizationsOutMillimes
        });
      }
    } else if (p.politiqueImpayeAppliquee === "SUIVI_PIECE") {
      // Bounced in SUIVI_PIECE: invoices stay settled, piece carries reliquat_impaye_tnd
      if (p.activeInvoiceAllocatedMillimes > 0n) {
        entries.push({
          id: `pay-inv-${p.id}`,
          docType: "PAYMENT",
          docId: p.id,
          numero: p.numeroReglement,
          date: p.dateReglement,
          sortOrder: 3,
          createdAtMs: p.createdAt.getTime(),
          typeMouvement: "REGLEMENT",
          libelle: `Règlement ${pieceInfo}`,
          statut: p.statut,
          note: rsNote,
          debitMillimes: 0n,
          creditMillimes: p.activeInvoiceAllocatedMillimes
        });
      }
      if (p.activeRegularizationsOutMillimes > 0n) {
        entries.push({
          id: `pay-reg-${p.id}`,
          docType: "PAYMENT",
          docId: p.id,
          numero: p.numeroReglement,
          date: p.dateReglement,
          sortOrder: 4,
          createdAtMs: p.createdAt.getTime(),
          typeMouvement: "REGULARISATION_IMPAYE",
          libelle: `Régularisation impayé (${pieceInfo})`,
          statut: p.statut,
          note: null,
          debitMillimes: 0n,
          creditMillimes: p.activeRegularizationsOutMillimes
        });
      }

      // Debit the bounced net amount (matching reliquat_impaye_tnd before regularizations/representation)
      const bounceDebit = p.montantEncaisseMillimes;
      if (bounceDebit > 0n) {
        entries.push({
          id: `pay-bounce-${p.id}`,
          docType: "PAYMENT",
          docId: p.id,
          numero: p.numeroReglement,
          date: p.dateRejet ?? p.dateReglement,
          sortOrder: 5,
          createdAtMs: p.createdAt.getTime() + 1,
          typeMouvement: "REJET_IMPAYE",
          libelle: `Rejet impayé (${pieceInfo})`,
          statut: p.statut,
          note: rsNote ? `SUIVI_PIECE • ${rsNote}` : "SUIVI_PIECE",
          debitMillimes: bounceDebit,
          creditMillimes: 0n
        });
      }

      // If later re-presented and cleared (statut === ENCAISSE, reliquat_impaye === 0)
      if (p.statut === "ENCAISSE") {
        const clearedViaRepresentation =
          bounceDebit > p.activeRegularizationsInMillimes
            ? bounceDebit - p.activeRegularizationsInMillimes
            : 0n;
        if (clearedViaRepresentation > 0n) {
          entries.push({
            id: `pay-repr-${p.id}`,
            docType: "PAYMENT",
            docId: p.id,
            numero: p.numeroReglement,
            date: p.dateEncaissement ?? p.dateRejet ?? p.dateReglement,
            sortOrder: 6,
            createdAtMs: p.createdAt.getTime() + 2,
            typeMouvement: "ENCAISSEMENT_REPRESENTATION",
            libelle: `Encaissement après représentation (${pieceInfo})`,
            statut: p.statut,
            note: "SUIVI_PIECE",
            debitMillimes: 0n,
            creditMillimes: clearedViaRepresentation
          });
        }
      }
    } else if (p.politiqueImpayeAppliquee === "REOUVERTURE_FACTURE") {
      // Bounced in REOUVERTURE_FACTURE:
      // - If RS was RECU: activeInvoiceAllocatedMillimes holds RS, and montantEncaisseMillimes was reversed in-place.
      // - If RS was absent or EN_ATTENTE (auto ANNULE): activeInvoiceAllocatedMillimes === 0, cancelledInvoiceAllocatedMillimes holds full original allocation.
      const isRsKept = p.withholdingCertStatus === "RECU" && p.activeInvoiceAllocatedMillimes > 0n;
      const reversedAmount = isRsKept
        ? p.montantEncaisseMillimes
        : p.cancelledInvoiceAllocatedMillimes;
      const originalCredit = p.activeInvoiceAllocatedMillimes + reversedAmount;

      if (originalCredit > 0n) {
        entries.push({
          id: `pay-inv-${p.id}`,
          docType: "PAYMENT",
          docId: p.id,
          numero: p.numeroReglement,
          date: p.dateReglement,
          sortOrder: 3,
          createdAtMs: p.createdAt.getTime(),
          typeMouvement: "REGLEMENT",
          libelle: `Règlement ${pieceInfo}`,
          statut: p.statut,
          note: rsNote,
          debitMillimes: 0n,
          creditMillimes: originalCredit
        });
      }

      if (reversedAmount > 0n) {
        const bounceNote = isRsKept
          ? `REOUVERTURE_FACTURE • RS RECU conservée (${millimesToTnd(p.activeInvoiceAllocatedMillimes)} TND)`
          : p.withholdingCertStatus === "ANNULE"
            ? "REOUVERTURE_FACTURE • RS annulée automatiquement"
            : "REOUVERTURE_FACTURE";

        entries.push({
          id: `pay-bounce-${p.id}`,
          docType: "PAYMENT",
          docId: p.id,
          numero: p.numeroReglement,
          date: p.dateRejet ?? p.dateReglement,
          sortOrder: 5,
          createdAtMs: p.createdAt.getTime() + 1,
          typeMouvement: "REJET_IMPAYE",
          libelle: `Rejet impayé — réouverture facture (${pieceInfo})`,
          statut: p.statut,
          note: bounceNote,
          debitMillimes: reversedAmount,
          creditMillimes: 0n
        });
      }
    }
  }

  // Deterministic chronological ASC sort
  entries.sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
    return a.id.localeCompare(b.id);
  });

  let soldeInitialMillimes = 0n;
  let runningBalance = 0n;
  let totalDebitMillimes = 0n;
  let totalCreditMillimes = 0n;
  const allLines: StatementLine[] = [];

  for (const entry of entries) {
    if (params.dateTo && entry.date > params.dateTo) {
      continue;
    }
    if (params.dateFrom && entry.date < params.dateFrom) {
      soldeInitialMillimes += entry.debitMillimes - entry.creditMillimes;
      runningBalance = soldeInitialMillimes;
      continue;
    }

    totalDebitMillimes += entry.debitMillimes;
    totalCreditMillimes += entry.creditMillimes;
    runningBalance += entry.debitMillimes - entry.creditMillimes;

    allLines.push({
      id: entry.id,
      docType: entry.docType,
      docId: entry.docId,
      numero: entry.numero,
      date: entry.date,
      typeMouvement: entry.typeMouvement,
      libelle: entry.libelle,
      statut: entry.statut,
      note: entry.note,
      debitTnd: millimesToTnd(entry.debitMillimes),
      creditTnd: millimesToTnd(entry.creditMillimes),
      soldeProgressifTnd: millimesToTnd(runningBalance)
    });
  }

  return {
    soldeInitialTnd: millimesToTnd(soldeInitialMillimes),
    totalDebitTnd: millimesToTnd(totalDebitMillimes),
    totalCreditTnd: millimesToTnd(totalCreditMillimes),
    soldeFinalTnd: millimesToTnd(runningBalance),
    avancesNonLettreesTnd: millimesToTnd(avancesNonLettreesMillimes),
    allLines
  };
}
