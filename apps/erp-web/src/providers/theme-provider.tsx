import * as React from "react";

export type ThemeMode = "light" | "dark" | "system";

const THEME_COOKIE = "erp_theme";

function readThemeCookie(): ThemeMode {
  if (typeof document === "undefined") return "system";
  const entry = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${THEME_COOKIE}=`));
  const value = entry ? decodeURIComponent(entry.slice(THEME_COOKIE.length + 1)) : undefined;
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }
  return "system";
}

function writeThemeCookie(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  document.cookie = `${THEME_COOKIE}=${encodeURIComponent(theme)}; path=/; max-age=31536000; SameSite=Lax`;
}

function resolveDark(mode: ThemeMode): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: ThemeMode) => void;
}

const ThemeContext = React.createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<ThemeMode>(() => readThemeCookie());
  const [isDark, setIsDark] = React.useState<boolean>(() => resolveDark(readThemeCookie()));

  React.useEffect(() => {
    const apply = (mode: ThemeMode) => {
      const dark = resolveDark(mode);
      setIsDark(dark);
      document.documentElement.classList.toggle("dark", dark);
    };

    apply(theme);

    if (theme !== "system") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mediaQuery.addEventListener("change", onChange);
    return () => mediaQuery.removeEventListener("change", onChange);
  }, [theme]);

  const setTheme = React.useCallback((nextTheme: ThemeMode) => {
    writeThemeCookie(nextTheme);
    setThemeState(nextTheme);
  }, []);

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme: isDark ? "dark" : "light",
      setTheme
    }),
    [theme, isDark, setTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
