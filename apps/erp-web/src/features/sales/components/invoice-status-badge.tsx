import { useTranslation } from "react-i18next";
import { Badge, cn } from "@repo/ui";
import type {
  InvoiceStatus,
  PaymentScheduleStatus,
  PaymentSettlementStatus
} from "../types.js";

const INVOICE_STATUS_STYLES: Record<InvoiceStatus, string> = {
  EN_COURS:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-300",
  EN_VALIDATION:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
  VALIDEE:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300",
  ANNULEE:
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/15 dark:text-rose-300",
  ANNULEE_PAR_AVOIR:
    "border-violet-500/35 bg-violet-500/10 text-violet-700 dark:border-violet-400/35 dark:bg-violet-400/15 dark:text-violet-300"
};

const SETTLEMENT_STATUS_STYLES: Record<PaymentSettlementStatus, string> = {
  NON_REGLEE:
    "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:border-slate-400/30 dark:bg-slate-400/15 dark:text-slate-300",
  REGLEE_PARTIELLEMENT:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
  REGLEE_TOTALEMENT:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300",
  ANNULEE_PAR_AVOIR:
    "border-violet-500/35 bg-violet-500/10 text-violet-700 dark:border-violet-400/35 dark:bg-violet-400/15 dark:text-violet-300"
};

const SCHEDULE_STATUS_STYLES: Record<PaymentScheduleStatus, string> = {
  EN_ATTENTE:
    "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:border-slate-400/30 dark:bg-slate-400/15 dark:text-slate-300",
  REGLEE_PARTIELLEMENT:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
  REGLEE:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300",
  ANNULEE:
    "border-muted-foreground/30 bg-muted text-muted-foreground line-through"
};

export function InvoiceStatusBadge({
  status,
  className
}: {
  status: InvoiceStatus;
  className?: string;
}) {
  const { t } = useTranslation("sales");
  return (
    <Badge variant="outline" className={cn("font-medium", INVOICE_STATUS_STYLES[status], className)}>
      {t(`invoices.statuses.${status}`)}
    </Badge>
  );
}

export function SettlementStatusBadge({
  status,
  overdue = false,
  className
}: {
  status: PaymentSettlementStatus;
  overdue?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("sales");
  const isOverdue =
    overdue && status !== "REGLEE_TOTALEMENT" && status !== "ANNULEE_PAR_AVOIR";
  const overdueStyle = isOverdue
    ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:border-rose-400/40 dark:bg-rose-400/20 dark:text-rose-300"
    : SETTLEMENT_STATUS_STYLES[status];

  return (
    <Badge variant="outline" className={cn("font-medium", overdueStyle, className)}>
      {isOverdue
        ? t("invoices.settlements.OVERDUE")
        : t(`invoices.settlements.${status}`)}
    </Badge>
  );
}

export function ScheduleStatusBadge({
  status,
  className
}: {
  status: PaymentScheduleStatus;
  className?: string;
}) {
  const { t } = useTranslation("sales");
  return (
    <Badge variant="outline" className={cn("font-medium", SCHEDULE_STATUS_STYLES[status], className)}>
      {t(`invoices.scheduleStatuses.${status}`)}
    </Badge>
  );
}
