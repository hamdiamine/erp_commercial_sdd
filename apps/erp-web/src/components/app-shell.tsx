import * as React from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  User as UserIcon
} from "lucide-react";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  cn
} from "@repo/ui";
import { useLogoutMutation, usePermissions } from "../features/auth/use-permissions.js";
import { useFiscalYearsQuery } from "../features/company/hooks.js";
import { useQuotesPendingBadgeQuery } from "../features/sales/quotes-hooks.js";
import { useOrdersAlertBadgeQuery } from "../features/sales/orders-hooks.js";
import { useDeliveryNotesPendingBadgeQuery } from "../features/sales/delivery-notes-hooks.js";
import { useInvoicesPendingBadgeQuery } from "../features/sales/invoices-hooks.js";
import { useCreditNotesPendingBadgeQuery } from "../features/sales/credit-notes-hooks.js";
import { LanguageThemeControls } from "./language-theme-controls.js";
import {
  SIDEBAR_NAV_ENTRIES,
  filterNavEntriesByPermissions,
  findActiveNavContext,
  isNavItemActive,
  type NavEntry,
  type NavGroupItem,
  type NavLeafItem
} from "./sidebar-nav.js";

function SidebarLeafLink({
  item,
  active,
  collapsed,
  isChild,
  badgeCount,
  badgeVariant = "warning",
  onNavigate
}: {
  item: NavLeafItem;
  active: boolean;
  collapsed: boolean;
  isChild?: boolean;
  badgeCount?: number;
  badgeVariant?: "warning" | "danger";
  onNavigate?: () => void;
}) {
  const { t } = useTranslation("common");
  const Icon = item.icon;
  const label = t(item.labelKey);

  return (
    <Link
      to={item.to}
      {...(onNavigate ? { onClick: onNavigate } : {})}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(
        "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-primary/10 text-primary"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
        isChild && "py-1.5 text-sm",
        collapsed && "justify-center px-0"
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {!collapsed && <span className="min-w-0 flex-1 truncate text-start">{label}</span>}
      {!collapsed && badgeCount !== undefined && badgeCount > 0 && (
        <Badge
          variant={badgeVariant}
          dir="ltr"
          className="ms-auto px-1.5 py-0 text-[11px] tabular-nums"
        >
          {badgeCount}
        </Badge>
      )}
    </Link>
  );
}

function SidebarCollapsedGroup({
  group,
  pathname,
  onNavigate
}: {
  group: NavGroupItem;
  pathname: string;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const Icon = group.icon;
  const groupLabel = t(group.labelKey);
  const hasActiveChild = group.children.some((child) =>
    isNavItemActive(child.to, pathname, child.matchPrefixes)
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={groupLabel}
          aria-label={groupLabel}
          className={cn(
            "flex w-full items-center justify-center rounded-md px-0 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            hasActiveChild
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <Icon className="h-4 w-4 shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={8} className="w-56">
        <DropdownMenuLabel className="text-start text-xs font-semibold text-muted-foreground">
          {groupLabel}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {group.children.map((child) => {
          const ChildIcon = child.icon;
          const active = isNavItemActive(child.to, pathname, child.matchPrefixes);
          return (
            <DropdownMenuItem
              key={child.to}
              onSelect={() => {
                navigate(child.to);
                onNavigate?.();
              }}
              className={cn(
                "flex items-center gap-2 text-start",
                active && "bg-primary/10 font-medium text-primary focus:bg-primary/15 focus:text-primary"
              )}
            >
              <ChildIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">{t(child.labelKey)}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarNav({
  entries,
  collapsed,
  idPrefix,
  badges,
  onNavigate
}: {
  entries: readonly NavEntry[];
  collapsed: boolean;
  idPrefix: string;
  badges?: Partial<
    Record<
      | "quotesPending"
      | "ordersAlerts"
      | "deliveryNotesPending"
      | "invoicesPending"
      | "creditNotesPending",
      number
    >
  >;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation("common");
  const location = useLocation();

  const activeGroupId = React.useMemo(
    () => findActiveNavContext(entries, location.pathname)?.group?.id ?? null,
    [entries, location.pathname]
  );

  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>(() =>
    activeGroupId ? { [activeGroupId]: true } : {}
  );

  React.useEffect(() => {
    if (!activeGroupId) {
      return;
    }
    setOpenGroups((prev) => (prev[activeGroupId] ? prev : { ...prev, [activeGroupId]: true }));
  }, [activeGroupId]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  return (
    <nav aria-label={t("app.name")} className="flex-1 space-y-1 overflow-y-auto p-2">
      {entries.map((entry) => {
        if (entry.kind === "item") {
          return (
            <SidebarLeafLink
              key={entry.to}
              item={entry}
              active={isNavItemActive(entry.to, location.pathname, entry.matchPrefixes)}
              collapsed={collapsed}
              {...(onNavigate ? { onNavigate } : {})}
            />
          );
        }

        if (collapsed) {
          return (
            <SidebarCollapsedGroup
              key={entry.id}
              group={entry}
              pathname={location.pathname}
              {...(onNavigate ? { onNavigate } : {})}
            />
          );
        }

        const GroupIcon = entry.icon;
        const isOpen = Boolean(openGroups[entry.id]);
        const hasActiveChild = entry.children.some((child) =>
          isNavItemActive(child.to, location.pathname, child.matchPrefixes)
        );
        const panelId = `${idPrefix}-nav-group-${entry.id}`;

        return (
          <div key={entry.id} className="space-y-1">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => toggleGroup(entry.id)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                hasActiveChild
                  ? "bg-muted/80 text-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <span className="flex min-w-0 items-center gap-3">
                <GroupIcon
                  className={cn("h-4 w-4 shrink-0", hasActiveChild && "text-primary")}
                />
                <span className="truncate text-start">{t(entry.labelKey)}</span>
              </span>
              {isOpen ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 rtl:rotate-180" />
              )}
            </button>

            {isOpen && (
              <div
                id={panelId}
                className="ms-4 space-y-1 border-s border-border ps-3"
              >
                {entry.children.map((child) => (
                  <SidebarLeafLink
                    key={child.to}
                    item={child}
                    active={isNavItemActive(child.to, location.pathname, child.matchPrefixes)}
                    collapsed={false}
                    isChild
                    {...(child.badgeKey && badges?.[child.badgeKey]
                      ? {
                          badgeCount: badges[child.badgeKey],
                          badgeVariant: child.badgeKey === "ordersAlerts" ? "danger" : "warning"
                        }
                      : {})}
                    {...(onNavigate ? { onNavigate } : {})}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function AppShell() {
  const { t } = useTranslation(["common", "auth"]);
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const { user, tenant, permissions } = usePermissions();
  const fiscalYearsQuery = useFiscalYearsQuery(Boolean(user));
  const canSeeSalesQuotes =
    Boolean(user) &&
    permissions.includes("menu:sales") &&
    (permissions.includes("sales:read") ||
      permissions.includes("quote:create") ||
      permissions.includes("quote:validate"));
  const pendingQuotesBadgeQuery = useQuotesPendingBadgeQuery(canSeeSalesQuotes);
  const canSeeSalesOrders =
    Boolean(user) &&
    permissions.includes("menu:sales") &&
    (permissions.includes("sales:read") ||
      permissions.includes("sales.orders.read") ||
      permissions.includes("order:create") ||
      permissions.includes("sales.orders.write"));
  const ordersAlertBadgeQuery = useOrdersAlertBadgeQuery(canSeeSalesOrders);
  const canSeeSalesDeliveryNotes =
    Boolean(user) &&
    permissions.includes("menu:sales") &&
    (permissions.includes("sales:read") ||
      permissions.includes("sales.delivery_notes.read") ||
      permissions.includes("delivery_note:create") ||
      permissions.includes("sales.delivery_notes.write") ||
      permissions.includes("delivery_note:validate") ||
      permissions.includes("sales.delivery_notes.validate"));
  const pendingDeliveryNotesBadgeQuery = useDeliveryNotesPendingBadgeQuery(
    canSeeSalesDeliveryNotes
  );
  const canSeeSalesInvoices =
    Boolean(user) &&
    permissions.includes("menu:sales") &&
    (permissions.includes("sales:read") ||
      permissions.includes("sales.invoices.read") ||
      permissions.includes("invoice:create") ||
      permissions.includes("sales.invoices.write") ||
      permissions.includes("invoice:validate") ||
      permissions.includes("sales.invoices.validate"));
  const pendingInvoicesBadgeQuery = useInvoicesPendingBadgeQuery(canSeeSalesInvoices);
  const canSeeSalesCreditNotes =
    Boolean(user) &&
    permissions.includes("menu:sales") &&
    (permissions.includes("sales:read") ||
      permissions.includes("sales.credit_notes.read") ||
      permissions.includes("credit_note:create") ||
      permissions.includes("sales.credit_notes.write") ||
      permissions.includes("credit_note:validate") ||
      permissions.includes("sales.credit_notes.validate"));
  const pendingCreditNotesBadgeQuery = useCreditNotesPendingBadgeQuery(canSeeSalesCreditNotes);
  const sidebarBadges = React.useMemo(
    () => ({
      quotesPending: pendingQuotesBadgeQuery.data ?? 0,
      ordersAlerts: ordersAlertBadgeQuery.data ?? 0,
      deliveryNotesPending: pendingDeliveryNotesBadgeQuery.data ?? 0,
      invoicesPending: pendingInvoicesBadgeQuery.data ?? 0,
      creditNotesPending: pendingCreditNotesBadgeQuery.data ?? 0
    }),
    [
      pendingQuotesBadgeQuery.data,
      ordersAlertBadgeQuery.data,
      pendingDeliveryNotesBadgeQuery.data,
      pendingInvoicesBadgeQuery.data,
      pendingCreditNotesBadgeQuery.data
    ]
  );
  const logoutMutation = useLogoutMutation();

  const visibleNavEntries = React.useMemo(
    () => filterNavEntriesByPermissions(SIDEBAR_NAV_ENTRIES, new Set(permissions)),
    [permissions]
  );

  const defaultFiscalYear = React.useMemo(
    () =>
      fiscalYearsQuery.data?.find((fy) => fy.is_default) ??
      fiscalYearsQuery.data?.[0] ??
      null,
    [fiscalYearsQuery.data]
  );

  const activeNav = React.useMemo(
    () => findActiveNavContext(SIDEBAR_NAV_ENTRIES, location.pathname),
    [location.pathname]
  );

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-e border-border bg-card transition-all duration-200 md:flex",
          collapsed ? "w-16" : "w-64"
        )}
      >
        <div className="flex h-14 items-center justify-between px-3">
          {!collapsed && (
            <div className="min-w-0 text-start">
              <p className="truncate text-sm font-semibold text-foreground">
                {tenant?.company_name ?? t("common:app.name")}
              </p>
              <p className="truncate text-xs text-muted-foreground">{t("common:app.subtitle")}</p>
            </div>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={t("common:nav.toggleSidebar")}
            className={cn(collapsed && "mx-auto")}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            ) : (
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
            )}
          </Button>
        </div>

        <Separator />
        <SidebarNav
          entries={visibleNavEntries}
          collapsed={collapsed}
          idPrefix="desktop"
          badges={sidebarBadges}
        />
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-card/95 px-4 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile Sheet Menu */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label={t("common:nav.openMenu")}
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="start" closeLabel={t("common:nav.closeMenu")}>
                <SheetHeader>
                  <SheetTitle>{tenant?.company_name ?? t("common:app.name")}</SheetTitle>
                  <SheetDescription>{t("common:app.subtitle")}</SheetDescription>
                </SheetHeader>
                <Separator className="my-4" />
                <SidebarNav
                  entries={visibleNavEntries}
                  collapsed={false}
                  idPrefix="mobile"
                  badges={sidebarBadges}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>

            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              {activeNav?.group && (
                <>
                  <span className="hidden truncate text-muted-foreground sm:inline">
                    {t(`common:${activeNav.group.labelKey}`)}
                  </span>
                  <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground rtl:rotate-180 sm:inline" />
                </>
              )}
              <span className="truncate font-medium text-foreground">
                {activeNav ? t(`common:${activeNav.item.labelKey}`) : t("common:nav.home")}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Active Fiscal Year Badge */}
            <div className="hidden items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs sm:flex">
              <CalendarRange className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-muted-foreground">{t("common:fiscalYear.activeLabel")}:</span>
              <Badge variant={defaultFiscalYear ? "success" : "secondary"} dir="ltr" className="tabular-nums">
                {defaultFiscalYear ? defaultFiscalYear.label : t("common:fiscalYear.none")}
              </Badge>
            </div>

            <LanguageThemeControls />

            {/* User Profile & Logout Menu */}
            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="gap-2">
                    <UserIcon className="h-4 w-4" />
                    <span className="hidden max-w-[140px] truncate sm:inline">
                      {user.first_name} {user.last_name}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {user.first_name} {user.last_name}
                    </p>
                    <p dir="ltr" className="truncate text-xs font-normal text-muted-foreground">
                      {user.email}
                    </p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      void handleLogout();
                    }}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="me-2 h-4 w-4 rtl:rotate-180" />
                    <span>{t("auth:menu.logout")}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </header>

        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
