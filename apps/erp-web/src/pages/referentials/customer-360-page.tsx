import * as React from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  BookOpen,
  FileSpreadsheet,
  Info,
  LayoutDashboard,
  ShoppingCart,
  Wallet
} from "lucide-react";
import { Badge, Button, Skeleton, cn } from "@repo/ui";
import { ErrorState } from "../../components/page-states.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import { Client360AlertsBanner, type Client360AlertActions } from "../../features/referentials/client-360/client-360-aging-alerts.js";
import { Client360Header } from "../../features/referentials/client-360/client-360-header.js";
import { Client360Kpis } from "../../features/referentials/client-360/client-360-kpis.js";
import { useClient360DashboardQuery } from "../../features/referentials/client-360/hooks.js";
import { AnalyticsTab } from "../../features/referentials/client-360/tabs/analytics-tab.js";
import { BillingTab } from "../../features/referentials/client-360/tabs/billing-tab.js";
import { OverviewTab } from "../../features/referentials/client-360/tabs/overview-tab.js";
import { ProfileTab } from "../../features/referentials/client-360/tabs/profile-tab.js";
import { SalesCycleTab } from "../../features/referentials/client-360/tabs/sales-cycle-tab.js";
import { StatementTab } from "../../features/referentials/client-360/tabs/statement-tab.js";
import { TreasuryTab } from "../../features/referentials/client-360/tabs/treasury-tab.js";
import type {
  BillingSubTab,
  Client360TabId,
  SalesSubTab,
  TreasurySubTab
} from "../../features/referentials/client-360/types.js";
import type { PortfolioTabStatus, WithholdingCertStatus } from "../../features/treasury/types.js";

export function Customer360Page() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation(["referentials", "common"]);
  const { hasAnyPermission } = usePermissions();

  const canSeeSales = hasAnyPermission([
    "sales:read",
    "quote:create",
    "quote:validate",
    "order:create",
    "sales.orders.read",
    "sales.orders.write",
    "delivery_note:create",
    "sales.delivery_notes.read",
    "sales.delivery_notes.write"
  ]);
  const canSeeBilling = hasAnyPermission([
    "sales:read",
    "sales.invoices.read",
    "invoice:create",
    "sales.invoices.write",
    "invoice:validate",
    "sales.invoices.validate",
    "sales.credit_notes.read",
    "credit_note:create",
    "sales.credit_notes.write"
  ]);
  const canSeeTreasury = hasAnyPermission([
    "treasury:read",
    "payment:create",
    "payment:allocate",
    "payment:cancel",
    "payment:clear_bounce",
    "remittance:manage",
    "withholding_tax:cancel"
  ]);
  const canSeeStatement = hasAnyPermission([
    "referentials:read",
    "customers:manage",
    "sales:read",
    "sales.invoices.read",
    "treasury:read",
    "payment:create",
    "payment:allocate"
  ]);
  const canSeeProfile = hasAnyPermission(["referentials:read", "customers:manage"]);

  const [activeTab, setActiveTab] = React.useState<Client360TabId>("overview");
  const [salesSubTab, setSalesSubTab] = React.useState<SalesSubTab>("quotes");
  const [unbilledBlOnly, setUnbilledBlOnly] = React.useState(false);

  const [billingSubTab, setBillingSubTab] = React.useState<BillingSubTab>("invoices");
  const [openInvoicesOnly, setOpenInvoicesOnly] = React.useState(false);
  const [overdueInvoicesOnly, setOverdueInvoicesOnly] = React.useState(false);

  const [treasurySubTab, setTreasurySubTab] = React.useState<TreasurySubTab>("payments");
  const [portfolioStatus, setPortfolioStatus] = React.useState<PortfolioTabStatus>("TOUS");
  const [rsStatus, setRsStatus] = React.useState<WithholdingCertStatus | "ALL">("ALL");

  const dashboardQuery = useClient360DashboardQuery(id);

  const alertActions: Client360AlertActions = React.useMemo(
    () => ({
      onOpenImpayes: () => {
        if (!canSeeTreasury) return;
        setPortfolioStatus("IMPAYE");
        setTreasurySubTab("portfolio");
        setActiveTab("treasury");
      },
      onOpenUnbilledBl: () => {
        if (!canSeeSales) return;
        setUnbilledBlOnly(true);
        setSalesSubTab("deliveryNotes");
        setActiveTab("sales");
      },
      onOpenQuotes: () => {
        if (!canSeeSales) return;
        setSalesSubTab("quotes");
        setActiveTab("sales");
      },
      onOpenPendingRs: () => {
        if (!canSeeTreasury) return;
        setRsStatus("EN_ATTENTE");
        setTreasurySubTab("withholding");
        setActiveTab("treasury");
      },
      onOpenOpenInvoices: (overdueOnly: boolean) => {
        if (!canSeeBilling) return;
        setBillingSubTab("invoices");
        setOpenInvoicesOnly(true);
        setOverdueInvoicesOnly(overdueOnly);
        setActiveTab("billing");
      }
    }),
    [canSeeBilling, canSeeSales, canSeeTreasury]
  );

  if (dashboardQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return (
      <ErrorState
        title={t("referentials:client360.errorTitle")}
        description={
          dashboardQuery.error instanceof Error
            ? dashboardQuery.error.message
            : t("common:errors.generic")
        }
        onRetry={() => void dashboardQuery.refetch()}
      />
    );
  }

  const dashboard = dashboardQuery.data;

  const salesCount =
    dashboard.compteurs.devis !== null ||
    dashboard.compteurs.commandes !== null ||
    dashboard.compteurs.bonsLivraison !== null
      ? (dashboard.compteurs.devis ?? 0) +
        (dashboard.compteurs.commandes ?? 0) +
        (dashboard.compteurs.bonsLivraison ?? 0)
      : null;

  const billingCount =
    dashboard.compteurs.factures !== null || dashboard.compteurs.avoirs !== null
      ? (dashboard.compteurs.factures ?? 0) + (dashboard.compteurs.avoirs ?? 0)
      : null;

  const treasuryCount =
    dashboard.compteurs.reglements !== null ? dashboard.compteurs.reglements : null;

  const allTabs: Array<{
    id: Client360TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number | null | undefined;
    visible: boolean;
  }> = [
    {
      id: "overview",
      label: t("referentials:client360.tabs.overview"),
      icon: LayoutDashboard,
      visible: true
    },
    {
      id: "analytics",
      label: t("referentials:client360.tabs.analytics"),
      icon: BarChart3,
      visible: canSeeSales && dashboard.permissionsScope.sales
    },
    {
      id: "statement",
      label: t("referentials:client360.tabs.statement"),
      icon: BookOpen,
      visible: canSeeStatement
    },
    {
      id: "sales",
      label: t("referentials:client360.tabs.sales"),
      icon: ShoppingCart,
      count: salesCount,
      visible: canSeeSales && dashboard.permissionsScope.sales
    },
    {
      id: "billing",
      label: t("referentials:client360.tabs.billing"),
      icon: FileSpreadsheet,
      count: billingCount,
      visible: canSeeBilling && dashboard.permissionsScope.sales
    },
    {
      id: "treasury",
      label: t("referentials:client360.tabs.treasury"),
      icon: Wallet,
      count: treasuryCount,
      visible: canSeeTreasury && dashboard.permissionsScope.treasury
    },
    {
      id: "profile",
      label: t("referentials:client360.tabs.profile"),
      icon: Info,
      visible: canSeeProfile
    }
  ];
  const tabs = allTabs.filter((tab) => tab.visible);

  return (
    <div className="space-y-4 pb-8">
      {/* 1. Persistent Sticky Header */}
      <Client360Header
        profil={dashboard.profil}
        isRefreshing={dashboardQuery.isFetching}
        onRefresh={() => void dashboardQuery.refetch()}
      />

      {/* 2. 6 Compact KPI Cards */}
      <Client360Kpis
        kpis={dashboard.kpis}
        permissionsScope={dashboard.permissionsScope}
        canSeeSales={canSeeSales || canSeeBilling}
        canSeeTreasury={canSeeTreasury}
      />

      {/* 3. Actionable Alerts Banner (only shown if > 0) */}
      <Client360AlertsBanner alertes={dashboard.alertes} actions={alertActions} />

      {/* 4. 6 Lazy-Loaded Tabs */}
      <div
        role="tablist"
        aria-label={t("referentials:client360.tabsAria")}
        className="flex items-center gap-1 overflow-x-auto border-b border-border pb-2"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              variant={active ? "default" : "ghost"}
              size="sm"
              className={cn("shrink-0 gap-1.5", !active && "text-muted-foreground")}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count !== null ? (
                <Badge
                  variant={active ? "secondary" : "outline"}
                  className="px-1.5 py-0 text-[10px] tabular-nums"
                >
                  {tab.count}
                </Badge>
              ) : null}
            </Button>
          );
        })}
      </div>

      {/* Tab Content Panels (lazy loaded) */}
      <div>
        {activeTab === "overview" ? (
          <OverviewTab dashboard={dashboard} actions={alertActions} />
        ) : null}

        {activeTab === "analytics" && canSeeSales && id ? (
          <AnalyticsTab clientId={id} enabled={activeTab === "analytics"} />
        ) : null}

        {activeTab === "statement" && canSeeStatement && id ? (
          <StatementTab clientId={id} enabled={activeTab === "statement"} />
        ) : null}

        {activeTab === "sales" && canSeeSales && id ? (
          <SalesCycleTab
            clientId={id}
            enabled={activeTab === "sales"}
            subTab={salesSubTab}
            onSubTabChange={setSalesSubTab}
            unbilledBlOnly={unbilledBlOnly}
            onUnbilledBlOnlyChange={setUnbilledBlOnly}
            counts={{
              devis: dashboard.compteurs.devis,
              commandes: dashboard.compteurs.commandes,
              bonsLivraison: dashboard.compteurs.bonsLivraison
            }}
          />
        ) : null}

        {activeTab === "billing" && canSeeBilling && id ? (
          <BillingTab
            clientId={id}
            enabled={activeTab === "billing"}
            subTab={billingSubTab}
            onSubTabChange={setBillingSubTab}
            openInvoicesOnly={openInvoicesOnly}
            onOpenInvoicesOnlyChange={setOpenInvoicesOnly}
            overdueInvoicesOnly={overdueInvoicesOnly}
            onOverdueInvoicesOnlyChange={setOverdueInvoicesOnly}
            counts={{
              factures: dashboard.compteurs.factures,
              avoirs: dashboard.compteurs.avoirs
            }}
          />
        ) : null}

        {activeTab === "treasury" && canSeeTreasury && id ? (
          <TreasuryTab
            clientId={id}
            enabled={activeTab === "treasury"}
            subTab={treasurySubTab}
            onSubTabChange={setTreasurySubTab}
            portfolioStatus={portfolioStatus}
            onPortfolioStatusChange={setPortfolioStatus}
            rsStatus={rsStatus}
            onRsStatusChange={setRsStatus}
            counts={{
              reglements: dashboard.compteurs.reglements,
              portefeuille: dashboard.compteurs.portefeuille,
              certificatsRs: dashboard.compteurs.certificatsRs
            }}
          />
        ) : null}

        {activeTab === "profile" && canSeeProfile && id ? (
          <ProfileTab clientId={id} enabled={activeTab === "profile"} />
        ) : null}
      </div>
    </div>
  );
}
