import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  Home,
  Languages,
  Menu,
  Monitor,
  Moon,
  Sun
} from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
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
import { type SupportedLanguage } from "../i18n/config.js";
import { type ThemeMode, useTheme } from "../providers/theme-provider.js";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { t, i18n } = useTranslation("common");
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);

  const currentLang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";

  const handleLanguageChange = (value: string) => {
    const nextLang: SupportedLanguage = value === "ar" ? "ar" : "fr";
    void i18n.changeLanguage(nextLang);
  };

  const handleThemeChange = (value: string) => {
    if (value === "light" || value === "dark" || value === "system") {
      setTheme(value as ThemeMode);
    }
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
              <p className="truncate text-sm font-semibold text-foreground">{t("app.name")}</p>
              <p className="truncate text-xs text-muted-foreground">{t("app.subtitle")}</p>
            </div>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={t("nav.toggleSidebar")}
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

        <nav aria-label={t("app.name")} className="flex-1 p-2">
          <button
            type="button"
            aria-current="page"
            className={cn(
              "flex w-full items-center gap-3 rounded-md bg-primary/10 px-3 py-2 text-sm font-medium text-primary transition-colors",
              collapsed && "justify-center px-0"
            )}
          >
            <Home className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate text-start">{t("nav.home")}</span>}
          </button>
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur">
          <div className="flex items-center gap-2">
            {/* Mobile Sheet Menu */}
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label={t("nav.openMenu")}
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="start" closeLabel={t("nav.closeMenu")}>
                <SheetHeader>
                  <SheetTitle>{t("app.name")}</SheetTitle>
                  <SheetDescription>{t("app.subtitle")}</SheetDescription>
                </SheetHeader>
                <Separator className="my-4" />
                <nav aria-label={t("app.name")}>
                  <button
                    type="button"
                    aria-current="page"
                    className="flex w-full items-center gap-3 rounded-md bg-primary/10 px-3 py-2 text-sm font-medium text-primary"
                  >
                    <Home className="h-4 w-4 shrink-0" />
                    <span className="text-start">{t("nav.home")}</span>
                  </button>
                </nav>
              </SheetContent>
            </Sheet>

            <span className="text-sm font-medium text-muted-foreground">{t("nav.home")}</span>
          </div>

          {/* Right/End Controls: Language FR/AR & Theme Light/Dark/System */}
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={t("language.switchAria")}
                >
                  <Languages className="h-4 w-4" />
                  <span className="uppercase">{currentLang}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{t("language.label")}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup value={currentLang} onValueChange={handleLanguageChange}>
                  <DropdownMenuRadioItem value="fr">{t("language.fr")}</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="ar">{t("language.ar")}</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={t("theme.switchAria")}
                >
                  {resolvedTheme === "dark" ? (
                    <Moon className="h-4 w-4" />
                  ) : (
                    <Sun className="h-4 w-4" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{t("theme.label")}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup value={theme} onValueChange={handleThemeChange}>
                  <DropdownMenuRadioItem value="light">
                    <Sun className="me-2 h-4 w-4" />
                    <span>{t("theme.light")}</span>
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="dark">
                    <Moon className="me-2 h-4 w-4" />
                    <span>{t("theme.dark")}</span>
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="system">
                    <Monitor className="me-2 h-4 w-4" />
                    <span>{t("theme.system")}</span>
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
