export * from "@repo/fiscal-tn";

export const DOMAIN_CURRENCY = "TND" as const;
export const DOMAIN_DECIMAL_SCALE = 3 as const;

export interface DomainMetadata {
  readonly currency: typeof DOMAIN_CURRENCY;
  readonly decimalScale: typeof DOMAIN_DECIMAL_SCALE;
}

export function getDomainMetadata(): DomainMetadata {
  return {
    currency: DOMAIN_CURRENCY,
    decimalScale: DOMAIN_DECIMAL_SCALE
  };
}
