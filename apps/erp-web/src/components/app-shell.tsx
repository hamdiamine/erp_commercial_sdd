import * as React from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Building2,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  FolderTree,
  Home,
  LogOut,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  User as UserIcon,
  Users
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
import { Can } from "../features/auth/can.js";
import { useLogoutMutation, usePermissions } from "../features/auth/use-permissions.js";
import { useFiscalYearsQuery } from "../features/company/hooks.js";
import { LanguageThemeControls } from "./language-theme-controls.js";

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  anyOf?: readonly string[];
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: "/", labelKey: "nav.home", icon: Home },
  {
    to: "/settings/company",
    labelKey: "nav.companySettings",
    icon: Building2,
    anyOf: ["tenant:settings", "fiscal_years:manage"]
  },
  {
    to: "/settings/users",
    labelKey: "nav.users",
    icon: Users,
    permission: "users:manage"
  },
  {
    to: "/settings/roles",
    labelKey: "nav.roles",
    icon: ShieldCheck,
    permission: "roles:manage"
  },
  {
    to: "/referentials/parameters",
    labelKey: "nav.generalParameters",
    icon: SlidersHorizontal,
    anyOf: ["referentials:read", "parameters:manage"]
  },
  {
    to: "/referentials/vocabularies",
    labelKey: "nav.vocabularies",
    icon: FolderTree,
    anyOf: ["referentials:read", "vocabularies:manage"]
  }
];

function SidebarNav({
  collapsed,
  onNavigate
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation("common");
  const location = useLocation();

  return (
    <nav aria-label={t("app.name")} className="flex-1 space-y-1 p-2">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active =
          item.to === "/"
            ? location.pathname === "/"
            : location.pathname.startsWith(item.to);

        const link = (
          <Link
            key={item.to}
            to={item.to}
            {...(onNavigate ? { onClick: onNavigate } : {})}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
              collapsed && "justify-center px-0"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate text-start">{t(item.labelKey)}</span>}
          </Link>
        );

        if (item.permission || item.anyOf) {
          return (
            <Can
              key={item.to}
              {...(item.permission ? { permission: item.permission } : {})}
              {...(item.anyOf ? { anyOf: item.anyOf } : {})}
            >
              {link}
            </Can>
          );
        }

        return link;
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

  const { user, tenant } = usePermissions();
  const fiscalYearsQuery = useFiscalYearsQuery(Boolean(user));
  const logoutMutation = useLogoutMutation();

  const defaultFiscalYear = React.useMemo(
    () =>
      fiscalYearsQuery.data?.find((fy) => fy.is_default) ??
      fiscalYearsQuery.data?.[0] ??
      null,
    [fiscalYearsQuery.data]
  );

  const currentNav = NAV_ITEMS.find((item) =>
    item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to)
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
        <SidebarNav collapsed={collapsed} />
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
                <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <span className="truncate text-sm font-medium text-foreground">
              {currentNav ? t(`common:${currentNav.labelKey}`) : t("common:nav.home")}
            </span>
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
