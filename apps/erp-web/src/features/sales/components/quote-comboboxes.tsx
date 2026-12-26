import * as React from "react";
import { useTranslation } from "react-i18next";
import { ArticleCombobox as SharedArticleCombobox } from "../../../components/article-combobox.js";
import { ClientCombobox as SharedClientCombobox } from "../../../components/client-combobox.js";
import type { ArticleService, Customer } from "../../referentials/types.js";

interface CustomerComboboxProps {
  customers: readonly Customer[];
  value: string;
  onSelect: (customer: Customer) => void;
  disabled?: boolean;
  id?: string;
  ariaRequired?: boolean;
  error?: boolean;
}

export function CustomerCombobox({
  customers,
  value,
  onSelect,
  disabled = false,
  id,
  ariaRequired,
  error
}: CustomerComboboxProps) {
  const { t } = useTranslation("sales");

  const fallbackCustomer = React.useMemo(
    () => (value ? customers.find((c) => c.id === value) ?? null : null),
    [customers, value]
  );

  return (
    <SharedClientCombobox
      id={id}
      value={value}
      fallbackCustomer={fallbackCustomer}
      disabled={disabled}
      ariaRequired={ariaRequired}
      error={error}
      placeholder={t("quotes.header.selectClient")}
      searchPlaceholder={t("quotes.header.searchClientPlaceholder")}
      emptyLabel={t("quotes.header.noClientFound")}
      triggerClassName="h-10 px-3 text-sm"
      onChange={(_id, customer) => {
        if (customer) {
          onSelect(customer);
        }
      }}
    />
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
  const { t } = useTranslation("sales");

  return (
    <SharedArticleCombobox
      articles={articles}
      value={value}
      onSelect={onSelect}
      disabled={disabled}
      triggerRef={triggerRef}
      placeholder={t("quotes.lines.selectArticle")}
      searchPlaceholder={t("quotes.lines.searchArticlePlaceholder")}
      emptyLabel={t("quotes.lines.noArticleFound")}
    />
  );
}
