import { useTranslation } from "react-i18next";
import { Languages, Monitor, Moon, Sun } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@repo/ui";
import type { SupportedLanguage } from "../i18n/config.js";
import { type ThemeMode, useTheme } from "../providers/theme-provider.js";

export function LanguageThemeControls() {
  const { t, i18n } = useTranslation("common");
  const { theme, resolvedTheme, setTheme } = useTheme();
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
  );
}
