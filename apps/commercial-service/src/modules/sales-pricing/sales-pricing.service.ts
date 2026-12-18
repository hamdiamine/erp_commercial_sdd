import type { PriceListScope, TariffSource } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import type {
  PricingArticleRecord,
  PricingCustomerRecord,
  SalesPricingRepository
} from "./sales-pricing.repository.js";
import type { ResolveSalesPricingBody } from "./sales-pricing.schema.js";

export type VatSuspensionStatus = "NONE" | "VALID" | "EXPIRED" | "NOT_YET_VALID";

export interface LinkedArticleResolutionDto {
  article_id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  prix_unitaire_ht: string | null;
}

export interface SalesPricingResolveDto {
  prix_resolu: boolean;
  tarif_source: TariffSource;
  tarif_source_id: string | null;
  prix_unitaire_ht: string | null;
  taux_remise_pct: string;
  remise_max_pct: string | null;
  prix_verrouille_facture: boolean;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code: string;
  taux_tva: string;
  vat_suspension_status: VatSuspensionStatus;
  designation_fr: string;
  designation_ar: string | null;
  unite_code: string;
  elements_lies: LinkedArticleResolutionDto[];
}

function parseIsoDateUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function formatDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Exact BigInt scaling for decimal strings (zero floating-point).
 */
export function decimalToScaledBigInt(raw: string, scale: number): bigint {
  const trimmed = raw.trim();
  const [intPart = "0", fracPart = ""] = trimmed.split(".");
  const padded = fracPart.slice(0, scale).padEnd(scale, "0");
  return BigInt(`${intPart}${padded}`);
}

export function extractSectorPathIds(path: string): string[] {
  return path
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

export function evaluateVatSuspensionStatus(
  customer: Pick<
    PricingCustomerRecord,
    "exonere_tva" | "vat_suspension_valid_from" | "vat_suspension_valid_until"
  >,
  dateDocumentIso: string
): VatSuspensionStatus {
  if (!customer.exonere_tva) {
    return "NONE";
  }
  if (!customer.vat_suspension_valid_from || !customer.vat_suspension_valid_until) {
    return "EXPIRED";
  }
  const fromIso = formatDateIso(customer.vat_suspension_valid_from);
  const untilIso = formatDateIso(customer.vat_suspension_valid_until);
  if (dateDocumentIso < fromIso) {
    return "NOT_YET_VALID";
  }
  if (dateDocumentIso > untilIso) {
    return "EXPIRED";
  }
  return "VALID";
}

function computeMinRemiseMaxPct(
  subFamilyMax: string | null,
  categoryMax: string | null
): string | null {
  if (subFamilyMax === null && categoryMax === null) return null;
  if (subFamilyMax === null) return categoryMax;
  if (categoryMax === null) return subFamilyMax;

  const sfScaled = decimalToScaledBigInt(subFamilyMax, 2);
  const catScaled = decimalToScaledBigInt(categoryMax, 2);
  return sfScaled <= catScaled ? subFamilyMax : categoryMax;
}

const PRICE_LIST_SCOPE_PRIORITY: Record<PriceListScope, number> = {
  CLIENT: 1,
  CONTRAT: 1,
  CATEGORIE_CLIENT: 2,
  GLOBAL: 3
};

function mapScopeToTariffSource(scope: PriceListScope): TariffSource {
  if (scope === "CLIENT" || scope === "CONTRAT") return "FICHE_CLIENT";
  if (scope === "CATEGORIE_CLIENT") return "FICHE_CATEGORIE";
  return "FICHE_GLOBAL";
}

export class SalesPricingService {
  constructor(private readonly repository: SalesPricingRepository) {}

  async resolve(
    ctx: TenantContext,
    body: ResolveSalesPricingBody
  ): Promise<SalesPricingResolveDto> {
    const qtyScaled = decimalToScaledBigInt(body.quantite, 3);
    if (qtyScaled <= 0n) {
      throw new AppError(400, "VALIDATION_ERROR", "La quantité doit être strictement positive");
    }

    const customer = await this.repository.findCustomerForPricing(ctx.tenantId, body.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const article = await this.repository.findArticleForPricing(ctx.tenantId, body.article_id);
    if (!article) {
      throw new AppError(404, "NOT_FOUND", "Article introuvable");
    }

    return this.resolveWithLoadedEntities(
      ctx.tenantId,
      customer,
      article,
      body.date_document,
      qtyScaled,
      true
    );
  }

  async resolveWithLoadedEntities(
    tenantId: string,
    customer: PricingCustomerRecord,
    article: PricingArticleRecord,
    dateDocumentIso: string,
    qtyScaled: bigint,
    includeLinked: boolean
  ): Promise<SalesPricingResolveDto> {
    const dateDocument = parseIsoDateUtc(dateDocumentIso);

    // 1. Priority 1: Active Price Lists (ref_fiche_tarif)
    const priceListCandidates = await this.repository.findActivePriceListsForArticle(
      tenantId,
      article.id,
      customer.id,
      customer.categorie_client_id,
      dateDocument
    );

    priceListCandidates.sort((a, b) => {
      const pDiff = PRICE_LIST_SCOPE_PRIORITY[a.portee] - PRICE_LIST_SCOPE_PRIORITY[b.portee];
      if (pDiff !== 0) return pDiff;
      const dateDiff = b.date_debut.getTime() - a.date_debut.getTime();
      if (dateDiff !== 0) return dateDiff;
      return b.updated_at.getTime() - a.updated_at.getTime();
    });

    let prixResolu = false;
    let tarifSource: TariffSource = "MANUEL";
    let tarifSourceId: string | null = null;
    let prixUnitaireHt: string | null = null;
    let tauxRemisePct = "0.00";

    for (const pl of priceListCandidates) {
      const matchingLine = pl.lignes.find((line) => {
        if (line.article_id !== article.id) return false;
        const minScaled = decimalToScaledBigInt(line.qte_min, 3);
        const maxScaled = decimalToScaledBigInt(line.qte_max, 3);
        return qtyScaled >= minScaled && qtyScaled <= maxScaled;
      });
      if (matchingLine) {
        prixResolu = true;
        tarifSource = mapScopeToTariffSource(pl.portee);
        tarifSourceId = pl.id;
        prixUnitaireHt = matchingLine.prix_unitaire_ht;
        tauxRemisePct = matchingLine.taux_remise_pct;
        break;
      }
    }

    // 2. Priority 2: Historical Pricing (ref_tarification + ref_tarification_periode)
    // Also consulted when P1 matched to resolve VAT from the active pricing period if available.
    let entiteIndexId: string | null = null;
    if (article.type_entite_indexation_id !== null) {
      const ancestorIds = extractSectorPathIds(customer.secteur_zone.path);
      const matchedAncestor = await this.repository.findSectorAncestorsByType(
        tenantId,
        ancestorIds,
        article.type_entite_indexation_id
      );
      entiteIndexId = matchedAncestor?.id ?? null;
    }

    const activePricings = await this.repository.findActivePricingsForArticle(
      tenantId,
      article.id,
      dateDocument
    );

    const pickPricing = (
      sectorId: string | null,
      categoryId: string | null
    ): {
      pricingId: string;
      period: {
        id: string;
        prix_unitaire_ht: string;
        tva: { id: string; code: string; taux: string };
      };
    } | null => {
      for (const rule of activePricings) {
        if (rule.secteur_zone_id !== sectorId || rule.categorie_client_id !== categoryId) {
          continue;
        }
        const period = rule.periods[0];
        if (period) {
          return {
            pricingId: rule.id,
            period
          };
        }
      }
      return null;
    };

    const cascadeChecks: Array<{
      source: TariffSource;
      match: ReturnType<typeof pickPricing>;
    }> = [];

    if (entiteIndexId !== null) {
      cascadeChecks.push({
        source: "TARIF_ENTITE_CAT",
        match: pickPricing(entiteIndexId, customer.categorie_client_id)
      });
      cascadeChecks.push({
        source: "TARIF_ENTITE",
        match: pickPricing(entiteIndexId, null)
      });
    }
    cascadeChecks.push({
      source: "TARIF_CAT",
      match: pickPricing(null, customer.categorie_client_id)
    });
    cascadeChecks.push({
      source: "TARIF_GLOBAL",
      match: pickPricing(null, null)
    });

    const winningRule = cascadeChecks.find((entry) => entry.match !== null);
    if (!prixResolu && winningRule?.match) {
      prixResolu = true;
      tarifSource = winningRule.source;
      tarifSourceId = winningRule.match.pricingId;
      prixUnitaireHt = winningRule.match.period.prix_unitaire_ht;
      tauxRemisePct = "0.00";
    }

    // 3. VAT resolution (pricing period VAT -> fallback family default VAT)
    const resolvedVat = winningRule?.match?.period.tva ?? article.famille.tva_defaut;

    // 4. VAT suspension status & FODEC
    const vatSuspensionStatus = evaluateVatSuspensionStatus(customer, dateDocumentIso);
    const soumisFodec = article.soumis_fodec && !customer.fodec_exempt;

    // 5. Discount cap
    const remiseMaxPct = computeMinRemiseMaxPct(
      article.sous_famille.remise_max_pct,
      customer.categorie_client.remise_max_pct
    );

    // 6. Linked articles (1-level non-recursive)
    const elementsLies: LinkedArticleResolutionDto[] = [];
    if (includeLinked && article.elements_lies_ids.length > 0) {
      const linkedArticles = await this.repository.findLinkedArticles(
        tenantId,
        article.elements_lies_ids
      );
      for (const linked of linkedArticles) {
        if (linked.id === article.id) continue;
        const linkedResolved = await this.resolveWithLoadedEntities(
          tenantId,
          customer,
          linked,
          dateDocumentIso,
          1000n,
          false
        );
        elementsLies.push({
          article_id: linked.id,
          code: linked.code,
          designation_fr: linked.designation_fr,
          designation_ar: linked.designation_ar,
          prix_unitaire_ht: linkedResolved.prix_unitaire_ht
        });
      }
    }

    return {
      prix_resolu: prixResolu,
      tarif_source: tarifSource,
      tarif_source_id: tarifSourceId,
      prix_unitaire_ht: prixUnitaireHt,
      taux_remise_pct: tauxRemisePct,
      remise_max_pct: remiseMaxPct,
      prix_verrouille_facture: article.prix_verrouille_facture,
      soumis_fodec: soumisFodec,
      tva_id: resolvedVat.id,
      tva_code: resolvedVat.code,
      taux_tva: resolvedVat.taux,
      vat_suspension_status: vatSuspensionStatus,
      designation_fr: article.designation_fr,
      designation_ar: article.designation_ar,
      unite_code: article.unite.code,
      elements_lies: elementsLies
    };
  }
}
