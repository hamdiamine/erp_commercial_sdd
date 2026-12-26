import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { SupplierCombobox } from "../../components/supplier-combobox.js";
import { Can } from "../../features/auth/can.js";
import { usePurchaseOrdersQuery } from "../../features/purchasing/hooks.js";
import type { PurchaseOrderStatus } from "../../features/purchasing/types.js";
import { getDocumentStatusBadgeVariant } from "../../lib/document-links.js";

const PO_STATUSES: readonly PurchaseOrderStatus[] = [
  "BROUILLON",
  "VALIDE",
  "RECUE_PARTIELLEMENT",
  "RECUE",
  "SOLDEE",
  "ANNULEE"
];

export function PurchaseOrdersListPage() {
  const { t } = useTranslation(["purchasing", "common"]);
  const navigate = useNavigate();

  const [search, setSearch] = React.useState("");
  const [fournisseurId, setFournisseurId] = React.useState("");
  const [statut, setStatut] = React.useState<PurchaseOrderStatus | "">("");
  const [page, setPage] = React.useState(1);

  const query = usePurchaseOrdersQuery({
    search: search.trim() || undefined,
    fournisseur_id: fournisseurId || undefined,
    statut,
    page,
    limit: 20
  });

  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("purchasing:orders.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("purchasing:orders.subtitle")}</p>
        </div>
        <Can permission="purchase_order:create">
          <Button onClick={() => navigate("/purchases/orders/new")}>
            <Plus className="h-4 w-4 me-1.5" aria-hidden="true" />
            {t("purchasing:orders.new")}
          </Button>
        </Can>
      </div>

      <Card className="border-border bg-card">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t("common:actions.search")}
              className="ps-9"
            />
          </div>
          <SupplierCombobox
            value={fournisseurId}
            allowClear
            ariaLabel={t("purchasing:common.supplier")}
            className="w-full sm:w-64"
            triggerClassName="h-10"
            onChange={(nextId) => {
              setFournisseurId(nextId);
              setPage(1);
            }}
          />
          <select
            value={statut}
            onChange={(e) => {
              setStatut(e.target.value as PurchaseOrderStatus | "");
              setPage(1);
            }}
            className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">{t("purchasing:common.allStatuses")}</option>
            {PO_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`common:linkedDocuments.statuses.${s}`)}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {query.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t("purchasing:orders.emptyTitle")}
          description={t("purchasing:orders.emptyDescription")}
        />
      ) : (
        <Card className="border-border bg-card">
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("purchasing:orders.numero")}</TableHead>
                  <TableHead>{t("purchasing:common.supplier")}</TableHead>
                  <TableHead>{t("purchasing:orders.dateCommande")}</TableHead>
                  <TableHead>{t("purchasing:orders.progress")}</TableHead>
                  <TableHead className="text-end">{t("purchasing:common.totalTtc")}</TableHead>
                  <TableHead>{t("purchasing:common.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((po) => {
                  const totalCmd = po.lignes.reduce((a, l) => a + Number(l.qte_commandee), 0);
                  const totalRec = po.lignes.reduce((a, l) => a + Number(l.qte_recue), 0);
                  const pct = totalCmd > 0 ? Math.min(100, Math.round((totalRec / totalCmd) * 100)) : 0;

                  return (
                    <TableRow
                      key={po.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => navigate(`/purchases/orders/${po.id}`)}
                    >
                      <TableCell dir="ltr" className="font-mono font-medium tabular-nums">
                        {po.numero_commande}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{po.fournisseur.raison_sociale}</div>
                        <div dir="ltr" className="text-xs text-muted-foreground font-mono">
                          {po.fournisseur.code}
                        </div>
                      </TableCell>
                      <TableCell dir="ltr" className="tabular-nums">
                        {po.date_commande}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 min-w-[110px]">
                          <div className="h-2 flex-1 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full bg-primary transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                            {pct}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell dir="ltr" className="text-end font-mono tabular-nums font-medium">
                        {po.total_ttc} TND
                      </TableCell>
                      <TableCell>
                        <Badge variant={getDocumentStatusBadgeVariant(po.statut)}>
                          {t(`common:linkedDocuments.statuses.${po.statut}`)}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {meta && meta.total_pages > 1 ? (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {t("common:states.pagination", {
              page: meta.page,
              totalPages: meta.total_pages,
              total: meta.total
            })}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              {t("common:actions.previous")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= meta.total_pages}
              onClick={() => setPage((p) => p + 1)}
            >
              {t("common:actions.next")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
