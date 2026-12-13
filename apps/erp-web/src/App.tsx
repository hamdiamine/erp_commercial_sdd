import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { DirectionProvider } from "@repo/ui";
import { getDirection, type SupportedLanguage } from "./i18n/config.js";
import { ThemeProvider } from "./providers/theme-provider.js";
import { AppShell } from "./components/app-shell.js";
import { HomePage } from "./pages/home-page.js";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false
    }
  }
});

export function App() {
  const { i18n } = useTranslation("common");
  const lang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";
  const dir = getDirection(lang);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <DirectionProvider dir={dir}>
          <AppShell>
            <HomePage />
          </AppShell>
        </DirectionProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
