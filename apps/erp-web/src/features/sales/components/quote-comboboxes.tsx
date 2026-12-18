import * as React from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { Button, Input, cn } from "@repo/ui";
import type { ArticleService, Customer } from "../../referentials/types.js";

interface CustomerComboboxProps {
  customers: readonly Customer[];
  value: string;
  onSelect: (customer: Customer) => void;
  disabled?: boolean;
}

export function CustomerCombobox({
  customers,
  value,
  onSelect,
  disabled = false
}: CustomerComboboxProps) {
  const { t } = useTranslation("sales");
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const selected = React.useMemo(
    () => customers.find((c) => c.id === value) ?? null,
    [customers, value]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers.slice(0, 40);
    return customers
      .filter(
        (c) =>
          c.code_client.toLowerCase().includes(q) ||
          c.raison_sociale.toLowerCase().includes(q) ||
          c.matricule_fiscal.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [customers, query]);

  React.useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <Button
        type="button"
        variant="outline"
        role="combobox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="h-10 w-full justify-between px-3 font-normal"
      >
        {selected ? (
          <span className="flex min-w-0 items-center gap-2 truncate">
            <span dir="ltr" className="shrink-0 font-mono text-xs font-semibold text-primary">
              {selected.code_client}
            </span>
            <span className="truncate font-medium text-foreground">{selected.raison_sociale}</span>
            <span dir="ltr" className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
              ({selected.matricule_fiscal})
            </span>
          </span>
        ) : (
          <span className="truncate text-muted-foreground">{t("quotes.header.selectClient")}</span>
        )}
        <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
      </Button>

      {open && !disabled && (
        <div className="absolute start-0 top-full z-40 mt-1 w-full rounded-md border border-border bg-popover p-2 shadow-lg">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("quotes.header.searchClientPlaceholder")}
              className="h-9 ps-8 text-sm"
            />
          </div>
          <div className="max-h-64 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                {t("quotes.header.noClientFound")}
              </p>
            ) : (
              filtered.map((customer) => {
                const isSelected = customer.id === value;
                return (
                  <button
                    key={customer.id}
                    type="button"
                    onClick={() => {
                      onSelect(customer);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-start text-sm hover:bg-muted",
                      isSelected && "bg-primary/10 text-primary"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span dir="ltr" className="font-mono text-xs font-semibold">
                          {customer.code_client}
                        </span>
                        <span className="truncate font-medium">{customer.raison_sociale}</span>
                      </div>
                      <p dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                        MF: {customer.matricule_fiscal}
                      </p>
                    </div>
                    {isSelected && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface ArticleComboboxProps {
  articles: readonly ArticleService[];
  value: string;
  onSelect: (article: ArticleService) => void;
  disabled?: boolean;
  triggerRef?: React.Ref<HTMLButtonElement>;
}

export function ArticleCombobox({
  articles,
  value,
  onSelect,
  disabled = false,
  triggerRef
}: ArticleComboboxProps) {
  const { t, i18n } = useTranslation("sales");
  const isAr = i18n.language === "ar";
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const selected = React.useMemo(
    () => articles.find((a) => a.id === value) ?? null,
    [articles, value]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const activeArticles = articles.filter((a) => a.statut === "ACTIF");
    if (!q) return activeArticles.slice(0, 40);
    return activeArticles
      .filter(
        (a) =>
          a.code.toLowerCase().includes(q) ||
          a.designation_fr.toLowerCase().includes(q) ||
          (a.designation_ar?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, 40);
  }, [articles, query]);

  React.useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        role="combobox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="h-9 w-full justify-between px-2.5 text-xs font-normal"
      >
        {selected ? (
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <span dir="ltr" className="shrink-0 font-mono font-semibold text-primary">
              {selected.code}
            </span>
            <span className="truncate text-foreground">
              {isAr && selected.designation_ar ? selected.designation_ar : selected.designation_fr}
            </span>
          </span>
        ) : (
          <span className="truncate text-muted-foreground">{t("quotes.lines.selectArticle")}</span>
        )}
        <ChevronsUpDown className="ms-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
      </Button>

      {open && !disabled && (
        <div className="absolute start-0 top-full z-50 mt-1 w-80 rounded-md border border-border bg-popover p-2 shadow-lg">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("quotes.lines.searchArticlePlaceholder")}
              className="h-8 ps-8 text-xs"
            />
          </div>
          <div className="max-h-60 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-2 py-3 text-center text-xs text-muted-foreground">
                {t("quotes.lines.noArticleFound")}
              </p>
            ) : (
              filtered.map((article) => {
                const isSelected = article.id === value;
                return (
                  <button
                    key={article.id}
                    type="button"
                    onClick={() => {
                      onSelect(article);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-start text-xs hover:bg-muted",
                      isSelected && "bg-primary/10 text-primary"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <span dir="ltr" className="me-1.5 font-mono font-semibold">
                        {article.code}
                      </span>
                      <span className="truncate">
                        {isAr && article.designation_ar
                          ? article.designation_ar
                          : article.designation_fr}
                      </span>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
