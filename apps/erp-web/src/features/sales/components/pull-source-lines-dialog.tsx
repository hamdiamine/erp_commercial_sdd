import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  CheckSquare,
  FileSearch,
  Lock,
  RefreshCw,
  Search,
  X
} from "lucide-react";
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  RequiredMark,
  Skeleton,
  cn
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";

export interface PullSourceLine {
  id: string;
  documentId: string;
  documentNumber: string;
  referenceBcClient?: string | null;
  code: string;
  designation: string;
  unit: string;
  remainingQty: string;
  unitPriceHt?: string;
}

export interface PullSourceDocument {
  id: string;
  number: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  clientMf?: string;
  date: string;
  referenceBcClient?: string | null;
  totalTtc?: string;
  badgeText?: string;
  lines: PullSourceLine[];
}

export interface PullClientOption {
  id: string;
  code_client: string;
  raison_sociale: string;
}

export interface PullSelectedLineResult {
  lineId: string;
  documentId: string;
  quantite: string;
}

export interface PullSourceLinesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  mode: "single" | "multi";
  documents: PullSourceDocument[];
  clients: PullClientOption[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
  isSubmitting: boolean;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  clientFilterId: string;
  onClientFilterIdChange: (clientId: string) => void;
  searchPlaceholder: string;
  emptyText: string;
  confirmLabel: string;
  extraHeaderContent?: React.ReactNode;
  onConfirm: (selectedDocumentIds: string[], selectedLines: PullSelectedLineResult[]) => void;
}

function parseQty(raw: string): number {
  const normalized = raw.replace(",", ".").trim();
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

function formatQty3(n: number): string {
  return Math.max(0, n).toFixed(3);
}

export function PullSourceLinesDialog({
  open,
  onOpenChange,
  title,
  description,
  mode,
  documents,
  clients,
  isLoading,
  isError,
  onRetry,
  isSubmitting,
  searchQuery,
  onSearchQueryChange,
  clientFilterId,
  onClientFilterIdChange,
  searchPlaceholder,
  emptyText,
  confirmLabel,
  extraHeaderContent,
  onConfirm
}: PullSourceLinesDialogProps) {
  const { t } = useTranslation(["sales", "common"]);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);

  const [selectedDocIds, setSelectedDocIds] = React.useState<string[]>([]);
  const [lineSelection, setLineSelection] = React.useState<
    Record<string, { checked: boolean; qty: string }>
  >({});

  // Reset state & focus search input when modal opens
  React.useEffect(() => {
    if (open) {
      setSelectedDocIds([]);
      setLineSelection({});
      const timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  // Auto-lock client in multi mode once 1st document is selected
  const lockedClient = React.useMemo(() => {
    if (mode !== "multi" || selectedDocIds.length === 0) return null;
    const firstDoc = documents.find((d) => d.id === selectedDocIds[0]);
    if (!firstDoc) return null;
    return {
      id: firstDoc.clientId,
      code: firstDoc.clientCode,
      name: firstDoc.clientName
    };
  }, [mode, selectedDocIds, documents]);

  // Filter documents by locked client (in multi mode), clientFilterId, and searchQuery
  const visibleDocuments = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (lockedClient && doc.clientId !== lockedClient.id) return false;
      if (!lockedClient && clientFilterId && doc.clientId !== clientFilterId) return false;
      if (!q) return true;
      return (
        doc.number.toLowerCase().includes(q) ||
        doc.clientName.toLowerCase().includes(q) ||
        doc.clientCode.toLowerCase().includes(q) ||
        (doc.clientMf?.toLowerCase().includes(q) ?? false) ||
        (doc.referenceBcClient?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [documents, lockedClient, clientFilterId, searchQuery]);

  const handleToggleDocument = (doc: PullSourceDocument) => {
    if (mode === "single") {
      const already = selectedDocIds.includes(doc.id);
      if (already) {
        setSelectedDocIds([]);
        setLineSelection({});
      } else {
        setSelectedDocIds([doc.id]);
        const nextLines: Record<string, { checked: boolean; qty: string }> = {};
        for (const line of doc.lines) {
          if (parseQty(line.remainingQty) > 0) {
            nextLines[line.id] = { checked: true, qty: line.remainingQty };
          }
        }
        setLineSelection(nextLines);
      }
      return;
    }

    // Multi mode
    const already = selectedDocIds.includes(doc.id);
    if (already) {
      const nextDocIds = selectedDocIds.filter((id) => id !== doc.id);
      setSelectedDocIds(nextDocIds);
      setLineSelection((prev) => {
        const copy = { ...prev };
        for (const line of doc.lines) {
          delete copy[line.id];
        }
        return copy;
      });
    } else {
      setSelectedDocIds((prev) => [...prev, doc.id]);
      setLineSelection((prev) => {
        const copy = { ...prev };
        for (const line of doc.lines) {
          if (parseQty(line.remainingQty) > 0) {
            copy[line.id] = { checked: true, qty: line.remainingQty };
          }
        }
        return copy;
      });
    }
  };

  const handleResetClientLock = () => {
    setSelectedDocIds([]);
    setLineSelection({});
    onClientFilterIdChange("");
  };

  const selectedDocuments = React.useMemo(
    () => documents.filter((d) => selectedDocIds.includes(d.id)),
    [documents, selectedDocIds]
  );

  const displayedLines = React.useMemo(
    () => selectedDocuments.flatMap((d) => d.lines.filter((l) => parseQty(l.remainingQty) > 0)),
    [selectedDocuments]
  );

  const handleToggleLine = (line: PullSourceLine, checked: boolean) => {
    setLineSelection((prev) => ({
      ...prev,
      [line.id]: {
        checked,
        qty: prev[line.id]?.qty ?? line.remainingQty
      }
    }));
  };

  const handleQtyChange = (line: PullSourceLine, rawValue: string) => {
    const maxVal = parseQty(line.remainingQty);
    const parsed = parseQty(rawValue);
    let nextQty = rawValue;
    if (rawValue.trim() !== "" && parsed > maxVal) {
      nextQty = line.remainingQty;
    }
    setLineSelection((prev) => ({
      ...prev,
      [line.id]: {
        checked: true,
        qty: nextQty
      }
    }));
  };

  const activeSelectedLines = React.useMemo<PullSelectedLineResult[]>(() => {
    const out: PullSelectedLineResult[] = [];
    for (const line of displayedLines) {
      const state = lineSelection[line.id];
      if (!state?.checked) continue;
      const qtyNum = parseQty(state.qty);
      const maxNum = parseQty(line.remainingQty);
      if (qtyNum > 0 && qtyNum <= maxNum + 0.0001) {
        out.push({
          lineId: line.id,
          documentId: line.documentId,
          quantite: formatQty3(Math.min(qtyNum, maxNum))
        });
      }
    }
    return out;
  }, [displayedLines, lineSelection]);

  const hasInvalidQty = React.useMemo(() => {
    for (const line of displayedLines) {
      const state = lineSelection[line.id];
      if (!state?.checked) continue;
      const qtyNum = parseQty(state.qty);
      const maxNum = parseQty(line.remainingQty);
      if (qtyNum <= 0 || qtyNum > maxNum + 0.0001) {
        return true;
      }
    }
    return false;
  }, [displayedLines, lineSelection]);

  const canConfirm =
    selectedDocIds.length > 0 &&
    activeSelectedLines.length > 0 &&
    !hasInvalidQty &&
    !isSubmitting;

  const handleSubmit = () => {
    if (!canConfirm) return;
    const usedDocIds = Array.from(new Set(activeSelectedLines.map((l) => l.documentId)));
    onConfirm(usedDocIds, activeSelectedLines);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={t("common:actions.close", { defaultValue: "Fermer" })}
        className="flex max-h-[90vh] w-[95vw] max-w-5xl flex-col gap-4 overflow-hidden p-6"
      >
        <DialogHeader className="space-y-1 text-start">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileSearch className="h-5 w-5 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {/* Top filter bar: Client selector + Instant search + Client lock badge */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            {lockedClient ? (
              <div className="flex h-10 items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/5 px-3 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="truncate font-medium text-foreground">
                    {lockedClient.name}
                  </span>
                  <span dir="ltr" className="shrink-0 font-mono text-xs text-muted-foreground">
                    ({lockedClient.code})
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetClientLock}
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <X className="me-1 h-3.5 w-3.5" />
                  {t("sales:pull.resetClientLock")}
                </Button>
              </div>
            ) : (
              <select
                value={clientFilterId}
                onChange={(e) => onClientFilterIdChange(e.target.value)}
                aria-label={t("sales:pull.clientFilterLabel")}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">{t("sales:pull.allClients")}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code_client} — {c.raison_sociale}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="relative sm:col-span-7">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-10 ps-9 pe-8"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange("")}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={t("common:actions.clear", { defaultValue: "Effacer" })}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Optional contextual fields (e.g. N° BC Client for Quote -> Order) */}
        {extraHeaderContent && <div>{extraHeaderContent}</div>}

        {/* Master-Detail Body */}
        <div className="grid min-h-[320px] flex-1 grid-cols-1 gap-4 overflow-hidden lg:grid-cols-12">
          {/* Left pane: Eligible documents */}
          <div className="flex flex-col overflow-hidden rounded-md border border-border bg-muted/20 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold text-muted-foreground">
              <span>
                {t("sales:pull.eligibleDocuments", { count: visibleDocuments.length })}
              </span>
              {mode === "multi" && selectedDocIds.length > 0 && (
                <Badge variant="secondary" className="tabular-nums">
                  {t("sales:pull.selectedDocsCount", { count: selectedDocIds.length })}
                </Badge>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {isLoading ? (
                <div className="space-y-2 p-1">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : isError ? (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                  <AlertCircle className="h-6 w-6 text-destructive" />
                  <p className="text-xs text-muted-foreground">{t("sales:pull.loadError")}</p>
                  {onRetry && (
                    <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                      <RefreshCw className="me-1.5 h-3.5 w-3.5" />
                      {t("common:actions.retry", { defaultValue: "Réessayer" })}
                    </Button>
                  )}
                </div>
              ) : visibleDocuments.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1.5 py-10 text-center">
                  <FileSearch className="h-7 w-7 text-muted-foreground/60" />
                  <p className="text-xs text-muted-foreground">{emptyText}</p>
                </div>
              ) : (
                visibleDocuments.map((doc) => {
                  const isSelected = selectedDocIds.includes(doc.id);
                  return (
                    <div
                      key={doc.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleToggleDocument(doc)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleToggleDocument(doc);
                        }
                      }}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-md border p-2.5 text-start transition-colors",
                        isSelected
                          ? "border-primary bg-primary/10"
                          : "border-border bg-card hover:bg-muted/60"
                      )}
                    >
                      <div className="pt-0.5">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => handleToggleDocument(doc)}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            dir="ltr"
                            className="font-mono text-xs font-semibold text-foreground tabular-nums"
                          >
                            {doc.number}
                          </span>
                          <span
                            dir="ltr"
                            className="text-[11px] text-muted-foreground tabular-nums"
                          >
                            {doc.date}
                          </span>
                        </div>
                        <div className="truncate text-xs font-medium text-foreground">
                          {doc.clientName}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground">
                          <span className="truncate">
                            {doc.referenceBcClient ? (
                              <span dir="ltr" className="font-mono">
                                BC: {doc.referenceBcClient}
                              </span>
                            ) : (
                              <span dir="ltr" className="font-mono">
                                {doc.clientCode}
                              </span>
                            )}
                          </span>
                          {doc.totalTtc && (
                            <span
                              dir="ltr"
                              className="font-mono font-semibold text-foreground tabular-nums"
                            >
                              {doc.totalTtc} TND
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right pane: Lines selection & quantity adjustment */}
          <div className="flex flex-col overflow-hidden rounded-md border border-border bg-card lg:col-span-7">
            <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CheckSquare className="h-3.5 w-3.5 text-primary" />
                {t("sales:pull.linesHeader", { count: activeSelectedLines.length })}
              </span>
              {displayedLines.length > 0 && (
                <span className="text-[11px] font-normal text-muted-foreground">
                  {t("sales:pull.linesHint")}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto">
              {displayedLines.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-1.5 p-6 text-center">
                  <p className="text-sm font-medium text-muted-foreground">
                    {t("sales:pull.selectDocumentPrompt")}
                  </p>
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="sticky top-0 z-10 border-b border-border bg-muted/70 text-muted-foreground">
                    <tr>
                      <th className="w-9 px-2.5 py-2 text-center" />
                      <th className="px-2.5 py-2 text-start">{t("sales:pull.colArticle")}</th>
                      <th className="px-2.5 py-2 text-end">{t("sales:pull.colRemaining")}</th>
                      <th className="w-32 px-2.5 py-2 text-end">
                        {t("sales:pull.colQtyToPull")}
                        <RequiredMark />
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {displayedLines.map((line) => {
                      const state = lineSelection[line.id] ?? {
                        checked: false,
                        qty: line.remainingQty
                      };
                      const qtyVal = parseQty(state.qty);
                      const maxVal = parseQty(line.remainingQty);
                      const isQtyInvalid =
                        state.checked && (qtyVal <= 0 || qtyVal > maxVal + 0.0001);

                      return (
                        <tr
                          key={line.id}
                          className={cn(
                            "transition-colors",
                            state.checked ? "bg-primary/[0.03]" : "opacity-60"
                          )}
                        >
                          <td className="px-2.5 py-2 text-center">
                            <Checkbox
                              checked={state.checked}
                              onCheckedChange={(v) => handleToggleLine(line, Boolean(v))}
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                dir="ltr"
                                className="font-mono text-[11px] font-semibold text-primary"
                              >
                                {line.code}
                              </span>
                              {mode === "multi" && (
                                <Badge variant="outline" className="px-1.5 py-0 text-[10px]" dir="ltr">
                                  {line.documentNumber}
                                </Badge>
                              )}
                            </div>
                            <div className="truncate font-medium text-foreground max-w-[260px]">
                              {line.designation}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-end">
                            <span dir="ltr" className="font-mono tabular-nums text-muted-foreground">
                              {line.remainingQty} {line.unit}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 text-end">
                            <Input
                              type="number"
                              step="0.001"
                              min="0.001"
                              max={line.remainingQty}
                              dir="ltr"
                              disabled={!state.checked}
                              aria-required={state.checked}
                              value={state.qty}
                              onChange={(e) => handleQtyChange(line, e.target.value)}
                              className={cn(
                                "h-8 w-28 ms-auto text-end font-mono text-xs tabular-nums",
                                isQtyInvalid && "border-destructive focus-visible:ring-destructive"
                              )}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="flex flex-col-reverse gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-xs text-muted-foreground">
            {activeSelectedLines.length > 0 && (
              <div>
                {t("sales:pull.summaryReady", {
                  lines: activeSelectedLines.length,
                  docs: selectedDocIds.length
                })}
              </div>
            )}
            <RequiredFieldsLegend />
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              {t("common:actions.cancel", { defaultValue: "Annuler" })}
            </Button>
            <Button type="button" onClick={handleSubmit} disabled={!canConfirm}>
              {isSubmitting
                ? t("common:actions.loading", { defaultValue: "Traitement..." })
                : confirmLabel}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
