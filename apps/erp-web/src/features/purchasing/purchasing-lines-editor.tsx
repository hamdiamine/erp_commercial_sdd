import * as React from "react";
import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import { calculateDocumentTotals, type DocumentType, type FiscalLineInput } from "@repo/fiscal-tn";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { ArticleCombobox, type ArticleComboboxItem } from "../../components/article-combobox.js";
import { useStockLevelsQuery } from "../inventory/hooks.js";
import { useCatalogTreeQuery } from "../referentials/catalog-hooks.js";

export interface EditablePurchasingLine {
  key: string;
  article_id: string;
  designation_fr: string;
  unite_code: string;
  quantite: string;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
  soumis_fodec: boolean;
  tva_id: string;
  commande_ligne_id?: string | null;
  br_ligne_id?: string | null;
  facture_ligne_id?: string | null;
  max_quantite?: string;
}

export interface ArticleOption extends ArticleComboboxItem {
  soumis_fodec?: boolean;
  famille_id?: string;
  famille?: { tva_defaut_id?: string } | null;
  tva_defaut_id?: string;
  unite?: { code?: string } | null;
}

export interface VatOption {
  id: string;
  code: string;
  taux: string;
}

function parseMillimesSafe(val: string): number {
  const cleaned = val.trim().replace(",", ".");
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 1000);
}

function parseBpsSafe(val: string): number {
  const cleaned = val.trim().replace(",", ".");
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

function formatMillimes(millimes: number): string {
  const sign = millimes < 0 ? "-" : "";
  const abs = Math.abs(millimes);
  const whole = Math.floor(abs / 1000);
  const frac = String(abs % 1000).padStart(3, "0");
  return `${sign}${whole}.${frac}`;
}

export function createEmptyPurchasingLine(defaultVatId: string): EditablePurchasingLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    article_id: "",
    designation_fr: "",
    unite_code: "U",
    quantite: "1.000",
    prix_unitaire_ht: "0.000",
    taux_remise_pct: "0.00",
    soumis_fodec: false,
    tva_id: defaultVatId
  };
}

export interface PurchasingLinesEditorProps {
  lines: EditablePurchasingLine[];
  onChange: (next: EditablePurchasingLine[]) => void;
  articles: ArticleOption[];
  vatRates: VatOption[];
  readOnly: boolean;
  documentType: DocumentType;
  documentDate: string;
  supplierVatRegime: "ASSUJETTI" | "NON_ASSUJETTI" | "SUSPENSION";
  vatSuspensionApplied: boolean;
  applyStampDuty: boolean;
  depotId?: string | null;
  quantityLabelKey?: string;
  allowAddRemove?: boolean;
}

export function PurchasingLinesEditor({
  lines,
  onChange,
  articles,
  vatRates,
  readOnly,
  documentType,
  documentDate,
  supplierVatRegime,
  vatSuspensionApplied,
  applyStampDuty,
  depotId,
  quantityLabelKey = "purchasing:common.quantity",
  allowAddRemove = true
}: PurchasingLinesEditorProps) {
  const { t } = useTranslation(["purchasing", "common"]);
  const defaultVatId = vatRates[0]?.id ?? "";

  const catalogTreeQuery = useCatalogTreeQuery();
  const stockLevelsQuery = useStockLevelsQuery({
    ...(depotId ? { depot_id: depotId } : {}),
    limit: 100
  });

  const vatMap = React.useMemo(() => new Map(vatRates.map((v) => [v.id, v])), [vatRates]);
  const articleMap = React.useMemo(() => new Map(articles.map((a) => [a.id, a])), [articles]);
  const familyVatMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const family of catalogTreeQuery.data ?? []) {
      if (family.tva_defaut_id) {
        map.set(family.id, family.tva_defaut_id);
      }
    }
    return map;
  }, [catalogTreeQuery.data]);

  const cumpByArticle = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const row of stockLevelsQuery.data?.data ?? []) {
      const val = Number(row.cump_tnd);
      if (Number.isFinite(val) && val > 0 && !map.has(row.article_id)) {
        map.set(row.article_id, row.cump_tnd);
      }
    }
    return map;
  }, [stockLevelsQuery.data]);

  const preview = React.useMemo(() => {
    if (lines.length === 0) return null;
    try {
      const isNonAssujetti = supplierVatRegime === "NON_ASSUJETTI";
      const applySusp = vatSuspensionApplied && !isNonAssujetti;
      const fiscalLines: FiscalLineInput[] = lines.map((l, idx) => {
        const vat = vatMap.get(l.tva_id);
        const qtyNum = Number(l.quantite.replace(",", "."));
        const qtySafe = Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum.toFixed(3) : "0.001";
        return {
          line_id: `l-${idx}`,
          quantity: qtySafe,
          unit_price_ht_millimes: parseMillimesSafe(l.prix_unitaire_ht),
          discount: { type: "PERCENT", value: parseBpsSafe(l.taux_remise_pct) },
          fodec_applicable: l.soumis_fodec,
          vat_code: vat?.code ?? "TVA0",
          vat_rate_bps: isNonAssujetti ? 0 : parseBpsSafe(vat?.taux ?? "0")
        };
      });

      return calculateDocumentTotals({
        document_type: documentType,
        document_date: /^\d{4}-\d{2}-\d{2}$/.test(documentDate) ? documentDate : "2026-01-01",
        tenant_config: {
          currency: "TND",
          fodec_rate_bps: 100,
          stamp_duty_millimes: 1000
        },
        customer: {
          fodec_exempt: false,
          stamp_duty_exempt: !applyStampDuty,
          vat_suspension: applySusp
            ? {
                certificate_number: "PREVIEW",
                valid_from: "2000-01-01",
                valid_until: "2099-12-31"
              }
            : null
        },
        ...(documentType === "CREDIT_NOTE"
          ? {
              credit_note_options: {
                credit_note_type: "PARTIAL" as const,
                original_stamp_duty_charged: applyStampDuty,
                refund_stamp_duty: applyStampDuty
              }
            }
          : {}),
        lines: fiscalLines
      });
    } catch {
      return null;
    }
  }, [lines, vatMap, documentType, documentDate, supplierVatRegime, vatSuspensionApplied, applyStampDuty]);

  const updateLine = (index: number, patch: Partial<EditablePurchasingLine>) => {
    const next = lines.map((l, i) => (i === index ? { ...l, ...patch } : l));
    onChange(next);
  };

  const handleArticleSelect = (index: number, articleId: string) => {
    const art = articleMap.get(articleId);
    if (!art) {
      updateLine(index, { article_id: "" });
      return;
    }
    const artVatId =
      art.tva_defaut_id ??
      art.famille?.tva_defaut_id ??
      (art.famille_id ? familyVatMap.get(art.famille_id) : undefined) ??
      defaultVatId;
    const cump = cumpByArticle.get(art.id);
    updateLine(index, {
      article_id: art.id,
      designation_fr: art.designation_fr,
      unite_code: art.unite?.code ?? "U",
      soumis_fodec: Boolean(art.soumis_fodec),
      tva_id: artVatId || defaultVatId,
      ...(cump ? { prix_unitaire_ht: cump } : {})
    });
  };

  return (
    <div className="space-y-4">
      <Card className="border-border bg-card">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="text-base">{t("purchasing:common.lines")}</CardTitle>
          {!readOnly && allowAddRemove ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange([...lines, createEmptyPurchasingLine(defaultVatId)])}
            >
              <Plus className="h-4 w-4 me-1.5" aria-hidden="true" />
              {t("purchasing:common.addLine")}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[240px]">{t("purchasing:common.article")}</TableHead>
                <TableHead className="min-w-[180px]">
                  <Label required className="text-xs font-medium text-muted-foreground">
                    {t("purchasing:common.designation")}
                  </Label>
                </TableHead>
                <TableHead className="w-[110px]">
                  <Label required className="text-xs font-medium text-muted-foreground">
                    {t(quantityLabelKey)}
                  </Label>
                </TableHead>
                <TableHead className="w-[125px]">
                  <Label required className="text-xs font-medium text-muted-foreground">
                    {t("purchasing:common.unitPriceHt")}
                  </Label>
                </TableHead>
                <TableHead className="w-[95px]">{t("purchasing:common.discountPct")}</TableHead>
                <TableHead className="w-[70px] text-center">{t("purchasing:common.fodec")}</TableHead>
                <TableHead className="w-[125px]">
                  <Label required className="text-xs font-medium text-muted-foreground">
                    {t("purchasing:common.vat")}
                  </Label>
                </TableHead>
                <TableHead className="w-[120px] text-end">{t("purchasing:common.netHt")}</TableHead>
                <TableHead className="w-[120px] text-end">{t("purchasing:common.totalTtc")}</TableHead>
                {!readOnly && allowAddRemove ? <TableHead className="w-[48px]" /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((line, idx) => {
                const calc = preview?.lines[idx];
                return (
                  <TableRow key={line.key}>
                    <TableCell>
                      <ArticleCombobox
                        articles={articles}
                        value={line.article_id}
                        disabled={readOnly || Boolean(line.br_ligne_id || line.commande_ligne_id)}
                        allowClear
                        clearLabel={t("purchasing:common.freeLine")}
                        placeholder={t("purchasing:common.freeLine")}
                        showStockModeBadge
                        ariaLabel={t("purchasing:common.article")}
                        onClear={() => handleArticleSelect(idx, "")}
                        onSelect={(art) => handleArticleSelect(idx, art.id)}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        disabled={readOnly}
                        value={line.designation_fr}
                        onChange={(e) => updateLine(idx, { designation_fr: e.target.value })}
                        aria-required="true"
                        className="h-9"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        disabled={readOnly}
                        dir="ltr"
                        className="h-9 tabular-nums text-end"
                        value={line.quantite}
                        onChange={(e) => updateLine(idx, { quantite: e.target.value })}
                        aria-required="true"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        disabled={readOnly}
                        dir="ltr"
                        className="h-9 tabular-nums text-end"
                        value={line.prix_unitaire_ht}
                        onChange={(e) => updateLine(idx, { prix_unitaire_ht: e.target.value })}
                        aria-required="true"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        disabled={readOnly}
                        dir="ltr"
                        className="h-9 tabular-nums text-end"
                        value={line.taux_remise_pct}
                        onChange={(e) => updateLine(idx, { taux_remise_pct: e.target.value })}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={line.soumis_fodec}
                        onChange={(e) => updateLine(idx, { soumis_fodec: e.target.checked })}
                        className="h-4 w-4 rounded border-input"
                      />
                    </TableCell>
                    <TableCell>
                      <select
                        disabled={readOnly}
                        value={line.tva_id}
                        onChange={(e) => updateLine(idx, { tva_id: e.target.value })}
                        aria-required="true"
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                      >
                        {vatRates.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.code} ({v.taux}%)
                          </option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell className="text-end font-mono text-sm tabular-nums" dir="ltr">
                      {calc ? formatMillimes(calc.net_ht_millimes) : "0.000"}
                    </TableCell>
                    <TableCell className="text-end font-mono text-sm font-medium tabular-nums" dir="ltr">
                      {calc ? formatMillimes(calc.line_ttc_millimes) : "0.000"}
                    </TableCell>
                    {!readOnly && allowAddRemove ? (
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={lines.length <= 1}
                          onClick={() => onChange(lines.filter((_, i) => i !== idx))}
                          aria-label={t("purchasing:common.removeLine")}
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {preview ? (
        <div className="flex justify-end">
          <Card className="w-full max-w-md border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t("purchasing:common.summary")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("purchasing:common.brutHt")}</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatMillimes(preview.totals.total_gross_ht_millimes)} TND
                </span>
              </div>
              {preview.totals.total_discount_millimes > 0 ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("purchasing:common.totalDiscount")}</span>
                  <span dir="ltr" className="font-mono tabular-nums">
                    -{formatMillimes(preview.totals.total_discount_millimes)} TND
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("purchasing:common.totalNetHt")}</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatMillimes(preview.totals.total_net_ht_millimes)} TND
                </span>
              </div>
              {preview.totals.total_fodec_millimes > 0 ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("purchasing:common.totalFodec")}</span>
                  <span dir="ltr" className="font-mono tabular-nums">
                    {formatMillimes(preview.totals.total_fodec_millimes)} TND
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("purchasing:common.totalVat")}</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatMillimes(preview.totals.total_vat_millimes)} TND
                </span>
              </div>
              {preview.totals.total_suspended_vat_millimes > 0 ? (
                <div className="flex justify-between text-amber-600 dark:text-amber-400">
                  <span>{t("purchasing:common.totalVatSuspended")}</span>
                  <span dir="ltr" className="font-mono tabular-nums">
                    {formatMillimes(preview.totals.total_suspended_vat_millimes)} TND
                  </span>
                </div>
              ) : null}
              {preview.totals.stamp_duty_millimes > 0 ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("purchasing:common.stampDuty")}</span>
                  <span dir="ltr" className="font-mono tabular-nums">
                    {formatMillimes(preview.totals.stamp_duty_millimes)} TND
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-border pt-2 font-semibold text-base">
                <span>{t("purchasing:common.netToPay")}</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatMillimes(preview.totals.total_ttc_millimes)} TND
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
