import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type {
  CreateQuoteWriteData,
  QuoteCustomerSummaryRecord,
  QuoteKpisRecord,
  QuoteListFilters,
  QuoteRecord,
  QuoteRejectionReasonRecord,
  QuotesRepository,
  QuoteVatRateRecord,
  QuoteVersionSummaryRecord,
  TenantFiscalParamsRecord,
  UpdateQuoteWriteData
} from "./modules/quotes/quotes.repository.js";
import type {
  PricingArticleRecord,
  PricingCustomerRecord,
  PricingPriceListCandidateRecord,
  PricingRuleCandidateRecord,
  PricingSectorNodeRecord,
  SalesPricingRepository
} from "./modules/sales-pricing/sales-pricing.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "33333333-3333-4333-8333-333333333333";
const USER_B = "44444444-4444-4444-8444-444444444444";

const CAT_VIP_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const CAT_PME_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const TYPE_DR_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
const DC_TUN_ID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";
const DR_SUD_ID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc2";
const GOV_SFAX_ID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3";
const SEC_SFAX_ID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc4";
const VAT_19_ID = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1";
const VAT_13_ID = "dddddddd-dddd-4ddd-8ddd-ddddddddddd2";
const ART_1_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1";
const ART_2_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2";
const ART_LINKED_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3";
const ART_NOPRICE_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4";
const CLIENT_1_ID = "ffffffff-ffff-4fff-8fff-fffffffffff1";
const CLIENT_2_ID = "ffffffff-ffff-4fff-8fff-fffffffffff2";
const CLIENT_SUSP_ID = "ffffffff-ffff-4fff-8fff-fffffffffff3";
const PAYMENT_TERM_ID = "12121212-1212-4121-8121-121212121212";
const REASON_REJET_ID = "13131313-1313-4131-8131-131313131313";
const PL_GLOBAL_ID = "14141414-1414-4141-8141-141414141411";
const PL_CAT_ID = "14141414-1414-4141-8141-141414141412";
const PL_CLIENT_ID = "14141414-1414-4141-8141-141414141413";

function headersFor(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

class InMemorySalesPricingRepository implements SalesPricingRepository {
  public customers: PricingCustomerRecord[] = [];
  public articles: PricingArticleRecord[] = [];
  public sectors: Array<PricingSectorNodeRecord & { tenant_id: string }> = [];
  public priceLists: Array<PricingPriceListCandidateRecord & { tenant_id: string; date_fin: Date }> =
    [];
  public pricings: Array<PricingRuleCandidateRecord & { tenant_id: string; article_id: string }> =
    [];

  async findCustomerForPricing(
    tenantId: string,
    clientId: string
  ): Promise<PricingCustomerRecord | null> {
    return this.customers.find((c) => c.tenant_id === tenantId && c.id === clientId) ?? null;
  }

  async findArticleForPricing(
    tenantId: string,
    articleId: string
  ): Promise<PricingArticleRecord | null> {
    return this.articles.find((a) => a.tenant_id === tenantId && a.id === articleId) ?? null;
  }

  async findSectorAncestorsByType(
    tenantId: string,
    ancestorIds: readonly string[],
    typeEntiteId: string
  ): Promise<PricingSectorNodeRecord | null> {
    return (
      this.sectors.find(
        (s) =>
          s.tenant_id === tenantId &&
          ancestorIds.includes(s.id) &&
          s.type_entite_id === typeEntiteId
      ) ?? null
    );
  }

  async findActivePriceListsForArticle(
    tenantId: string,
    articleId: string,
    clientId: string,
    categorieClientId: string,
    dateDocument: Date
  ): Promise<PricingPriceListCandidateRecord[]> {
    const t = dateDocument.getTime();
    return this.priceLists
      .filter((pl) => {
        if (pl.tenant_id !== tenantId) return false;
        if (pl.date_debut.getTime() > t || pl.date_fin.getTime() < t) return false;
        const scopeOk =
          ((pl.portee === "CLIENT" || pl.portee === "CONTRAT") && pl.client_id === clientId) ||
          (pl.portee === "CATEGORIE_CLIENT" && pl.categorie_client_id === categorieClientId) ||
          pl.portee === "GLOBAL";
        if (!scopeOk) return false;
        return pl.lignes.some((l) => l.article_id === articleId);
      })
      .map((pl) => ({
        ...pl,
        lignes: pl.lignes.filter((l) => l.article_id === articleId)
      }));
  }

  async findActivePricingsForArticle(
    tenantId: string,
    articleId: string,
    dateDocument: Date
  ): Promise<PricingRuleCandidateRecord[]> {
    const t = dateDocument.getTime();
    return this.pricings
      .filter((r) => r.tenant_id === tenantId && r.article_id === articleId && r.statut === "ACTIF")
      .map((r) => ({
        ...r,
        periods: r.periods
          .filter(
            (p) =>
              p.date_debut.getTime() <= t && (p.date_fin === null || p.date_fin.getTime() >= t)
          )
          .sort((a, b) => b.date_debut.getTime() - a.date_debut.getTime())
      }));
  }

  async findLinkedArticles(
    tenantId: string,
    articleIds: readonly string[]
  ): Promise<PricingArticleRecord[]> {
    return this.articles.filter(
      (a) => a.tenant_id === tenantId && articleIds.includes(a.id) && a.statut === "ACTIF"
    );
  }
}

class InMemoryQuotesRepository implements QuotesRepository {
  public quotes: QuoteRecord[] = [];
  public customers = new Map<string, QuoteCustomerSummaryRecord & { tenant_id: string }>();
  public paymentTerms = new Set<string>();
  public vatRates = new Map<string, QuoteVatRateRecord & { tenant_id: string }>();
  public rejectionReasons = new Map<string, QuoteRejectionReasonRecord & { tenant_id: string }>();
  public generatedPriceLists = new Map<string, { id: string; code: string; intitule: string }>();
  private sequences = new Map<string, number>();

  async expireOutdatedQuotes(
    tenantId: string,
    todayUtc: Date
  ): Promise<Array<{ id: string; numero_devis: string; date_expiration: Date }>> {
    const expired: Array<{ id: string; numero_devis: string; date_expiration: Date }> = [];
    for (const q of this.quotes) {
      if (
        q.tenant_id === tenantId &&
        q.statut === "VALIDE" &&
        !q.expiration_debloquee &&
        q.date_expiration.getTime() < todayUtc.getTime()
      ) {
        q.statut = "EXPIRE";
        expired.push({ id: q.id, numero_devis: q.numero_devis, date_expiration: q.date_expiration });
      }
    }
    return expired;
  }

  async list(
    tenantId: string,
    filters: QuoteListFilters
  ): Promise<{ rows: QuoteRecord[]; total: number; kpis: QuoteKpisRecord }> {
    const allTenant = this.quotes.filter((q) => q.tenant_id === tenantId);
    const filtered = allTenant.filter((q) => {
      if (filters.statut && q.statut !== filters.statut) return false;
      if (filters.clientId && q.client_id !== filters.clientId) return false;
      if (filters.search) {
        const s = filters.search.toLowerCase();
        const match =
          q.numero_devis.toLowerCase().includes(s) ||
          (q.client?.raison_sociale.toLowerCase().includes(s) ?? false) ||
          (q.client?.matricule_fiscal.toLowerCase().includes(s) ?? false);
        if (!match) return false;
      }
      return true;
    });

    const start = (filters.page - 1) * filters.limit;
    const rows = filtered.slice(start, start + filters.limit);

    const kpis: QuoteKpisRecord = {
      total_count: allTenant.length,
      en_cours_count: allTenant.filter((q) => q.statut === "EN_COURS").length,
      a_valider_count: allTenant.filter((q) => q.statut === "EN_VALIDATION").length,
      valides_count: allTenant.filter((q) => q.statut === "VALIDE").length,
      rejetes_count: allTenant.filter((q) => q.statut === "REJETE").length,
      expires_count: allTenant.filter((q) => q.statut === "EXPIRE").length,
      convertis_partiellement_count: allTenant.filter((q) => q.statut === "CONVERTI_PARTIELLEMENT")
        .length,
      convertis_count: allTenant.filter((q) => q.statut === "CONVERTI").length,
      montant_en_cours_tnd: "0.000",
      montant_valide_mois_tnd: "0.000",
      taux_conversion_pct: "0.0"
    };

    return { rows, total: filtered.length, kpis };
  }

  async findById(tenantId: string, id: string): Promise<QuoteRecord | null> {
    return this.quotes.find((q) => q.tenant_id === tenantId && q.id === id) ?? null;
  }

  async findVersionsByNumber(
    tenantId: string,
    numeroDevis: string
  ): Promise<QuoteVersionSummaryRecord[]> {
    return this.quotes
      .filter((q) => q.tenant_id === tenantId && q.numero_devis === numeroDevis)
      .sort((a, b) => b.version_num - a.version_num)
      .map((q) => ({
        id: q.id,
        numero_devis: q.numero_devis,
        version_num: q.version_num,
        statut: q.statut,
        date_devis: q.date_devis,
        total_ttc: q.total_ttc,
        created_at: q.created_at
      }));
  }

  async getMaxVersionNumber(tenantId: string, numeroDevis: string): Promise<number> {
    const versions = this.quotes
      .filter((q) => q.tenant_id === tenantId && q.numero_devis === numeroDevis)
      .map((q) => q.version_num);
    return versions.length > 0 ? Math.max(...versions) : 0;
  }

  async findCustomer(
    tenantId: string,
    clientId: string
  ): Promise<QuoteCustomerSummaryRecord | null> {
    const c = this.customers.get(clientId);
    if (!c || c.tenant_id !== tenantId) return null;
    return c;
  }

  async paymentTermExists(tenantId: string, paymentTermId: string): Promise<boolean> {
    return this.paymentTerms.has(`${tenantId}:${paymentTermId}`);
  }

  async findVatRateById(tenantId: string, vatId: string): Promise<QuoteVatRateRecord | null> {
    const v = this.vatRates.get(vatId);
    if (!v || v.tenant_id !== tenantId) return null;
    return v;
  }

  async findRejectionReason(
    tenantId: string,
    reasonId: string
  ): Promise<QuoteRejectionReasonRecord | null> {
    const r = this.rejectionReasons.get(reasonId);
    if (!r || r.tenant_id !== tenantId) return null;
    return r;
  }

  async getTenantFiscalParams(): Promise<TenantFiscalParamsRecord> {
    return { fodec_rate_bps: 100, stamp_duty_millimes: 1000 };
  }

  async create(data: CreateQuoteWriteData): Promise<QuoteRecord> {
    let numero = data.numero_devis;
    if (!numero) {
      const key = `${data.tenant_id}:QUOTE:${String(data.exercice)}`;
      const next = (this.sequences.get(key) ?? 0) + 1;
      this.sequences.set(key, next);
      numero = `DEV-${String(data.exercice)}-${String(next).padStart(5, "0")}`;
    }

    const id = crypto.randomUUID();
    const now = new Date();
    const customer = this.customers.get(data.client_id);

    const record: QuoteRecord = {
      id,
      tenant_id: data.tenant_id,
      numero_devis: numero,
      version_num: data.version_num,
      parent_devis_id: data.parent_devis_id,
      client_id: data.client_id,
      date_devis: data.date_devis,
      duree_validite_jours: data.duree_validite_jours,
      date_expiration: data.date_expiration,
      date_livraison_prevue: data.date_livraison_prevue,
      modalite_paiement_id: data.modalite_paiement_id,
      commercial_user_id: data.commercial_user_id,
      convertir_fiche_tarif: data.convertir_fiche_tarif,
      fiche_tarif_generee_id: null,
      statut: data.statut,
      alerte_encours: data.alerte_encours,
      depassement_encours_tnd: data.depassement_encours_tnd,
      motif_rejet_id: null,
      commentaire_rejet: null,
      validated_by: null,
      validated_at: null,
      expiration_debloquee: false,
      debloque_expiration_par: null,
      debloque_expiration_at: null,
      motif_deblocage_expiration: null,
      notes: data.notes,
      total_brut_ht: data.total_brut_ht,
      total_remise: data.total_remise,
      total_net_ht: data.total_net_ht,
      total_fodec: data.total_fodec,
      total_base_tva: data.total_base_tva,
      total_tva: data.total_tva,
      total_tva_suspendue: data.total_tva_suspendue,
      total_ttc: data.total_ttc,
      vat_breakdown_json: data.vat_breakdown_json,
      client_snapshot_json: null,
      created_at: now,
      created_by: data.created_by,
      updated_at: now,
      updated_by: data.updated_by,
      version_lock: 1,
      ...(customer ? { client: customer } : {}),
      modalite_paiement: {
        id: data.modalite_paiement_id,
        code: "30J",
        libelle_fr: "30 jours net",
        libelle_ar: null
      },
      motif_rejet: null,
      fiche_tarif_generee: null,
      lignes: data.lignes.map((l) => ({
        ...l,
        id: crypto.randomUUID(),
        tenant_id: data.tenant_id,
        devis_id: id,
        qte_commandee: "0.000",
        qte_facturee_directe: "0.000"
      })),
      converted_orders: []
    };

    this.quotes.push(record);
    return record;
  }

  async update(tenantId: string, id: string, data: UpdateQuoteWriteData): Promise<QuoteRecord> {
    const q = this.quotes.find((item) => item.tenant_id === tenantId && item.id === id);
    if (!q) throw new Error("Not found");
    q.date_devis = data.date_devis;
    q.duree_validite_jours = data.duree_validite_jours;
    q.date_expiration = data.date_expiration;
    q.date_livraison_prevue = data.date_livraison_prevue;
    q.modalite_paiement_id = data.modalite_paiement_id;
    q.convertir_fiche_tarif = data.convertir_fiche_tarif;
    q.alerte_encours = data.alerte_encours;
    q.depassement_encours_tnd = data.depassement_encours_tnd;
    q.notes = data.notes;
    q.total_brut_ht = data.total_brut_ht;
    q.total_remise = data.total_remise;
    q.total_net_ht = data.total_net_ht;
    q.total_fodec = data.total_fodec;
    q.total_base_tva = data.total_base_tva;
    q.total_tva = data.total_tva;
    q.total_tva_suspendue = data.total_tva_suspendue;
    q.total_ttc = data.total_ttc;
    q.vat_breakdown_json = data.vat_breakdown_json;
    q.updated_by = data.updated_by;
    q.updated_at = new Date();
    q.version_lock += 1;
    q.lignes = data.lignes.map((l) => ({
      ...l,
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      devis_id: id,
      qte_commandee: "0.000",
      qte_facturee_directe: "0.000"
    }));
    return q;
  }

  async submit(
    tenantId: string,
    id: string,
    alerteEncours: boolean,
    depassementEncoursTnd: string | null,
    updatedBy: string
  ): Promise<QuoteRecord> {
    const q = this.quotes.find((item) => item.tenant_id === tenantId && item.id === id)!;
    q.statut = "EN_VALIDATION";
    q.alerte_encours = alerteEncours;
    q.depassement_encours_tnd = depassementEncoursTnd;
    q.updated_by = updatedBy;
    q.version_lock += 1;
    return q;
  }

  async validateAndMaybeCreatePriceList(params: {
    tenantId: string;
    quoteId: string;
    validatedBy: string;
    validatedAt: Date;
    clientSnapshotJson: unknown;
    createPriceList?: {
      code: string;
      intitule: string;
      client_id: string;
      date_debut: Date;
      date_fin: Date;
      lignes: Array<{
        article_id: string;
        qte_min: string;
        qte_max: string;
        prix_unitaire_ht: string;
        taux_remise_pct: string;
      }>;
    };
  }): Promise<QuoteRecord> {
    const q = this.quotes.find(
      (item) => item.tenant_id === params.tenantId && item.id === params.quoteId
    )!;
    q.statut = "VALIDE";
    q.validated_by = params.validatedBy;
    q.validated_at = params.validatedAt;
    q.client_snapshot_json = params.clientSnapshotJson;
    if (params.createPriceList) {
      const existing = this.generatedPriceLists.get(params.quoteId);
      const pl = existing ?? {
        id: crypto.randomUUID(),
        code: params.createPriceList.code,
        intitule: params.createPriceList.intitule
      };
      this.generatedPriceLists.set(params.quoteId, pl);
      q.fiche_tarif_generee_id = pl.id;
      q.fiche_tarif_generee = pl;
    }
    q.version_lock += 1;
    return q;
  }

  async reject(
    tenantId: string,
    id: string,
    motifRejetId: string,
    commentaire: string | null,
    updatedBy: string
  ): Promise<QuoteRecord> {
    const q = this.quotes.find((item) => item.tenant_id === tenantId && item.id === id)!;
    q.statut = "REJETE";
    q.motif_rejet_id = motifRejetId;
    q.motif_rejet = this.rejectionReasons.get(motifRejetId) ?? null;
    q.commentaire_rejet = commentaire;
    q.updated_by = updatedBy;
    q.version_lock += 1;
    return q;
  }

  async unlockExpired(params: {
    tenantId: string;
    quoteId: string;
    userId: string;
    unlockedAt: Date;
    motif: string;
  }): Promise<QuoteRecord> {
    const q = this.quotes.find(
      (item) => item.tenant_id === params.tenantId && item.id === params.quoteId
    )!;
    q.expiration_debloquee = true;
    q.debloque_expiration_par = params.userId;
    q.debloque_expiration_at = params.unlockedAt;
    q.motif_deblocage_expiration = params.motif;
    q.updated_by = params.userId;
    q.version_lock += 1;
    return q;
  }
}

function createFixture() {
  const pricingRepo = new InMemorySalesPricingRepository();
  const quotesRepo = new InMemoryQuotesRepository();
  const eventPublisher = new InMemoryCommercialEventPublisher();

  // Sector hierarchy: DC-TUN -> DR-SUD (DIRECTION_REGIONALE) -> GOV-SFAX -> SEC-SFAX-1
  const sfaxPath = `/${DC_TUN_ID}/${DR_SUD_ID}/${GOV_SFAX_ID}/${SEC_SFAX_ID}/`;
  pricingRepo.sectors.push({
    tenant_id: TENANT_A,
    id: DR_SUD_ID,
    code: "DR-SUD",
    libelle_fr: "Direction Régionale Sud",
    type_entite_id: TYPE_DR_ID
  });

  // Customers
  const client1: QuoteCustomerSummaryRecord & { tenant_id: string } = {
    tenant_id: TENANT_A,
    id: CLIENT_1_ID,
    code_client: "CL-01",
    raison_sociale: "Société Alpha SARL",
    type_client: "MORALE",
    matricule_fiscal: "1234567/A/M/000",
    registre_rne: "B0123452020",
    email_facturation: "compta@alpha.tn",
    telephone: "+21671123456",
    adresse: "Tunis Centre",
    categorie_client_id: CAT_VIP_ID,
    niveau_risque: "SOLVABLE",
    secteur_zone_id: SEC_SFAX_ID,
    modalite_paiement_id: PAYMENT_TERM_ID,
    encours_autorise_tnd: "1000.000",
    encours_consomme_tnd: "800.000",
    exonere_tva: false,
    fodec_exempt: false,
    stamp_duty_exempt: false,
    vat_suspension_cert_number: null,
    vat_suspension_po_ref: null,
    vat_suspension_valid_from: null,
    vat_suspension_valid_until: null,
    statut: "ACTIF",
    categorie_client: { id: CAT_VIP_ID, remise_max_pct: "12.00" },
    secteur_zone: { id: SEC_SFAX_ID, path: sfaxPath }
  };

  const client2: QuoteCustomerSummaryRecord & { tenant_id: string } = {
    ...client1,
    id: CLIENT_2_ID,
    code_client: "CL-02",
    raison_sociale: "PME Sud Industrie",
    categorie_client_id: CAT_PME_ID,
    encours_autorise_tnd: "5000.000",
    encours_consomme_tnd: "0.000",
    categorie_client: { id: CAT_PME_ID, remise_max_pct: "10.00" }
  };

  const clientSusp: QuoteCustomerSummaryRecord & { tenant_id: string } = {
    ...client2,
    id: CLIENT_SUSP_ID,
    code_client: "CL-SUSP",
    raison_sociale: "Exportateurs Tunisie SA",
    exonere_tva: true,
    vat_suspension_cert_number: "ATT-2026-009",
    vat_suspension_po_ref: "BCV-44",
    vat_suspension_valid_from: new Date("2026-01-01T00:00:00.000Z"),
    vat_suspension_valid_until: new Date("2026-06-30T00:00:00.000Z")
  };

  for (const c of [client1, client2, clientSusp]) {
    pricingRepo.customers.push(c);
    quotesRepo.customers.set(c.id, c);
  }

  // Articles
  const art1: PricingArticleRecord = {
    id: ART_1_ID,
    tenant_id: TENANT_A,
    code: "ART-01",
    designation_fr: "Serveur Rack Pro",
    designation_ar: "خادم احترافي",
    type_entite_indexation_id: null,
    soumis_fodec: true,
    prix_verrouille_facture: true,
    elements_lies_ids: [ART_LINKED_ID],
    statut: "ACTIF",
    unite: { code: "U" },
    famille: { tva_defaut: { id: VAT_19_ID, code: "TVA-19", taux: "19.00" } },
    sous_famille: { remise_max_pct: "8.00" }
  };

  const art2: PricingArticleRecord = {
    id: ART_2_ID,
    tenant_id: TENANT_A,
    code: "ART-02",
    designation_fr: "Prestation Maintenance Régionale",
    designation_ar: null,
    type_entite_indexation_id: TYPE_DR_ID,
    soumis_fodec: false,
    prix_verrouille_facture: true,
    elements_lies_ids: [],
    statut: "ACTIF",
    unite: { code: "H" },
    famille: { tva_defaut: { id: VAT_19_ID, code: "TVA-19", taux: "19.00" } },
    sous_famille: { remise_max_pct: null }
  };

  const artLinked: PricingArticleRecord = {
    id: ART_LINKED_ID,
    tenant_id: TENANT_A,
    code: "ART-INST-01",
    designation_fr: "Mise en service sur site",
    designation_ar: null,
    type_entite_indexation_id: null,
    soumis_fodec: false,
    prix_verrouille_facture: false,
    elements_lies_ids: [],
    statut: "ACTIF",
    unite: { code: "FORF" },
    famille: { tva_defaut: { id: VAT_19_ID, code: "TVA-19", taux: "19.00" } },
    sous_famille: { remise_max_pct: null }
  };

  const artNoPrice: PricingArticleRecord = {
    ...artLinked,
    id: ART_NOPRICE_ID,
    code: "ART-FREE",
    designation_fr: "Prestation Sur Mesure"
  };

  pricingRepo.articles.push(art1, art2, artLinked, artNoPrice);

  // Price lists for ART-01 (Global, Cat VIP, Client CL-01 with tiers)
  pricingRepo.priceLists.push(
    {
      tenant_id: TENANT_A,
      id: PL_GLOBAL_ID,
      portee: "GLOBAL",
      client_id: null,
      categorie_client_id: null,
      date_debut: new Date("2026-01-01T00:00:00.000Z"),
      date_fin: new Date("2026-12-31T00:00:00.000Z"),
      updated_at: new Date("2026-01-01T00:00:00.000Z"),
      lignes: [
        {
          article_id: ART_1_ID,
          qte_min: "1.000",
          qte_max: "100.000",
          prix_unitaire_ht: "120.000",
          taux_remise_pct: "0.00"
        }
      ]
    },
    {
      tenant_id: TENANT_A,
      id: PL_CAT_ID,
      portee: "CATEGORIE_CLIENT",
      client_id: null,
      categorie_client_id: CAT_VIP_ID,
      date_debut: new Date("2026-01-01T00:00:00.000Z"),
      date_fin: new Date("2026-12-31T00:00:00.000Z"),
      updated_at: new Date("2026-01-02T00:00:00.000Z"),
      lignes: [
        {
          article_id: ART_1_ID,
          qte_min: "1.000",
          qte_max: "100.000",
          prix_unitaire_ht: "110.000",
          taux_remise_pct: "5.00"
        }
      ]
    },
    {
      tenant_id: TENANT_A,
      id: PL_CLIENT_ID,
      portee: "CLIENT",
      client_id: CLIENT_1_ID,
      categorie_client_id: null,
      date_debut: new Date("2026-01-01T00:00:00.000Z"),
      date_fin: new Date("2026-12-31T00:00:00.000Z"),
      updated_at: new Date("2026-01-03T00:00:00.000Z"),
      lignes: [
        {
          article_id: ART_1_ID,
          qte_min: "1.000",
          qte_max: "9.000",
          prix_unitaire_ht: "105.000",
          taux_remise_pct: "0.00"
        },
        {
          article_id: ART_1_ID,
          qte_min: "10.000",
          qte_max: "50.000",
          prix_unitaire_ht: "95.000",
          taux_remise_pct: "2.50"
        }
      ]
    }
  );

  // Historical pricings for ART-02 & ART-INST-01
  pricingRepo.pricings.push(
    {
      tenant_id: TENANT_A,
      id: crypto.randomUUID(),
      article_id: ART_2_ID,
      secteur_zone_id: null,
      categorie_client_id: null,
      statut: "ACTIF",
      periods: [
        {
          id: crypto.randomUUID(),
          prix_unitaire_ht: "200.000",
          date_debut: new Date("2026-01-01T00:00:00.000Z"),
          date_fin: null,
          tva: { id: VAT_19_ID, code: "TVA-19", taux: "19.00" }
        }
      ]
    },
    {
      tenant_id: TENANT_A,
      id: crypto.randomUUID(),
      article_id: ART_2_ID,
      secteur_zone_id: DR_SUD_ID,
      categorie_client_id: null,
      statut: "ACTIF",
      periods: [
        {
          id: crypto.randomUUID(),
          prix_unitaire_ht: "185.500",
          date_debut: new Date("2026-01-01T00:00:00.000Z"),
          date_fin: null,
          tva: { id: VAT_13_ID, code: "TVA-13", taux: "13.00" }
        }
      ]
    },
    {
      tenant_id: TENANT_A,
      id: crypto.randomUUID(),
      article_id: ART_2_ID,
      secteur_zone_id: DR_SUD_ID,
      categorie_client_id: CAT_PME_ID,
      statut: "ACTIF",
      periods: [
        {
          id: crypto.randomUUID(),
          prix_unitaire_ht: "170.000",
          date_debut: new Date("2026-01-01T00:00:00.000Z"),
          date_fin: new Date("2026-05-31T00:00:00.000Z"),
          tva: { id: VAT_13_ID, code: "TVA-13", taux: "13.00" }
        },
        {
          id: crypto.randomUUID(),
          prix_unitaire_ht: "175.000",
          date_debut: new Date("2026-06-01T00:00:00.000Z"),
          date_fin: null,
          tva: { id: VAT_13_ID, code: "TVA-13", taux: "13.00" }
        }
      ]
    },
    {
      tenant_id: TENANT_A,
      id: crypto.randomUUID(),
      article_id: ART_LINKED_ID,
      secteur_zone_id: null,
      categorie_client_id: null,
      statut: "ACTIF",
      periods: [
        {
          id: crypto.randomUUID(),
          prix_unitaire_ht: "50.000",
          date_debut: new Date("2026-01-01T00:00:00.000Z"),
          date_fin: null,
          tva: { id: VAT_19_ID, code: "TVA-19", taux: "19.00" }
        }
      ]
    }
  );

  quotesRepo.paymentTerms.add(`${TENANT_A}:${PAYMENT_TERM_ID}`);
  quotesRepo.vatRates.set(VAT_19_ID, {
    tenant_id: TENANT_A,
    id: VAT_19_ID,
    code: "TVA-19",
    taux: "19.00"
  });
  quotesRepo.vatRates.set(VAT_13_ID, {
    tenant_id: TENANT_A,
    id: VAT_13_ID,
    code: "TVA-13",
    taux: "13.00"
  });
  quotesRepo.rejectionReasons.set(REASON_REJET_ID, {
    tenant_id: TENANT_A,
    id: REASON_REJET_ID,
    code: "REJ-MARGE",
    libelle_fr: "Marge insuffisante",
    libelle_ar: "هامش ربح غير كاف"
  });

  const app = buildApp({
    eventPublisher,
    salesPricingRepository: pricingRepo,
    quotesRepository: quotesRepo
  });

  return { app, pricingRepo, quotesRepo, eventPublisher };
}

describe("Sales Flow Lot 1 — Pricing Resolution Engine", () => {
  it("resolves Priority 1 Price Lists (CLIENT > CATEGORIE > GLOBAL) with quantity tiers, discount cap, and linked items", async () => {
    const { app } = createFixture();
    const res = await app.inject({
      method: "POST",
      url: "/api/sales/pricing/resolve",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_1_ID,
        article_id: ART_1_ID,
        date_document: "2026-06-15",
        quantite: "12.000"
      }
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.prix_resolu).toBe(true);
    expect(body.tarif_source).toBe("FICHE_CLIENT");
    expect(body.tarif_source_id).toBe(PL_CLIENT_ID);
    expect(body.prix_unitaire_ht).toBe("95.000");
    expect(body.taux_remise_pct).toBe("2.50");
    // MIN(sub_family 8.00, cat VIP 12.00) = 8.00
    expect(body.remise_max_pct).toBe("8.00");
    // Fallback to family default VAT 19%
    expect(body.tva_code).toBe("TVA-19");
    expect(body.taux_tva).toBe("19.00");
    expect(body.soumis_fodec).toBe(true);
    expect(body.elements_lies).toHaveLength(1);
    expect(body.elements_lies[0]).toMatchObject({
      article_id: ART_LINKED_ID,
      code: "ART-INST-01",
      prix_unitaire_ht: "50.000"
    });
  });

  it("resolves Priority 2 Historical Pricing via ref_secteur_zone.path ancestor and date period", async () => {
    const { app } = createFixture();

    // CL-02 (CAT-PME, DR-SUD via path) on 2026-05-20 -> closed period 170.000
    const resMay = await app.inject({
      method: "POST",
      url: "/api/sales/pricing/resolve",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_2_ID,
        article_id: ART_2_ID,
        date_document: "2026-05-20",
        quantite: "1"
      }
    });
    expect(resMay.statusCode).toBe(200);
    expect(resMay.json()).toMatchObject({
      prix_resolu: true,
      tarif_source: "TARIF_ENTITE_CAT",
      prix_unitaire_ht: "170.000",
      tva_code: "TVA-13",
      taux_tva: "13.00"
    });

    // Same client on 2026-06-15 -> open period 175.000
    const resJune = await app.inject({
      method: "POST",
      url: "/api/sales/pricing/resolve",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_2_ID,
        article_id: ART_2_ID,
        date_document: "2026-06-15",
        quantite: "1"
      }
    });
    expect(resJune.statusCode).toBe(200);
    expect(resJune.json()).toMatchObject({
      tarif_source: "TARIF_ENTITE_CAT",
      prix_unitaire_ht: "175.000"
    });

    // CL-01 (CAT-VIP, no ENTITE+VIP rule -> falls back to TARIF_ENTITE DR-SUD 185.500)
    const resEntityOnly = await app.inject({
      method: "POST",
      url: "/api/sales/pricing/resolve",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_1_ID,
        article_id: ART_2_ID,
        date_document: "2026-06-15",
        quantite: "1"
      }
    });
    expect(resEntityOnly.statusCode).toBe(200);
    expect(resEntityOnly.json()).toMatchObject({
      tarif_source: "TARIF_ENTITE",
      prix_unitaire_ht: "185.500",
      tva_code: "TVA-13"
    });
  });

  it("returns MANUEL when no tariff exists and detects VALID vs EXPIRED VAT suspension", async () => {
    const { app } = createFixture();
    const resValid = await app.inject({
      method: "POST",
      url: "/api/sales/pricing/resolve",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_SUSP_ID,
        article_id: ART_NOPRICE_ID,
        date_document: "2026-06-15",
        quantite: "1"
      }
    });
    expect(resValid.statusCode).toBe(200);
    expect(resValid.json()).toMatchObject({
      prix_resolu: false,
      tarif_source: "MANUEL",
      prix_unitaire_ht: null,
      vat_suspension_status: "VALID"
    });

    const resExpired = await app.inject({
      method: "POST",
      url: "/api/sales/pricing/resolve",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_SUSP_ID,
        article_id: ART_NOPRICE_ID,
        date_document: "2026-07-01",
        quantite: "1"
      }
    });
    expect(resExpired.statusCode).toBe(200);
    expect(resExpired.json().vat_suspension_status).toBe("EXPIRED");
  });
});

describe("Sales Flow Lot 1 — Quotes Lifecycle, Fiscal Engine, PDF & Multi-Tenant Isolation", () => {
  it("executes full quote lifecycle: create -> update -> submit (credit alert) -> reject -> revise v2 -> validate + auto price list -> immutable -> PDF", async () => {
    const { app, eventPublisher } = createFixture();

    // 1. Create quote v1 (ART-01: 2 x 100.000, discount 10%, FODEC 1%, TVA 19% -> Net HT 180.000, FODEC 1.800, Base TVA 181.800, TVA 34.542, TTC 216.342, Stamp 0.000)
    // Client CL-01 has encours_consomme 800 + 216.342 = 1016.342 > 1000.000 -> alerte_encours = true!
    const createRes = await app.inject({
      method: "POST",
      url: "/api/sales/quotes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_1_ID,
        date_devis: "2026-06-01",
        duree_validite_jours: 30,
        date_livraison_prevue: "2026-06-10",
        modalite_paiement_id: PAYMENT_TERM_ID,
        convertir_fiche_tarif: true,
        lignes: [
          {
            article_id: ART_1_ID,
            quantite: "2.000",
            prix_unitaire_ht: "100.000",
            discount_type: "PERCENT",
            taux_remise_pct: 10
          }
        ]
      }
    });

    expect(createRes.statusCode).toBe(201);
    const v1 = createRes.json();
    expect(v1.numero_devis).toBe("DEV-2026-00001");
    expect(v1.version_num).toBe(1);
    expect(v1.statut).toBe("EN_COURS");
    expect(v1.date_expiration).toBe("2026-07-01");
    expect(v1.total_brut_ht).toBe("200.000");
    expect(v1.total_remise).toBe("20.000");
    expect(v1.total_net_ht).toBe("180.000");
    expect(v1.total_fodec).toBe("1.800");
    expect(v1.total_base_tva).toBe("181.800");
    expect(v1.total_tva).toBe("34.542");
    expect(v1.total_ttc).toBe("216.342");
    expect(v1.alerte_encours).toBe(true);
    expect(v1.depassement_encours_tnd).toBe("16.342");
    expect(v1.lignes[0].remise_depasse_plafond).toBe(true); // 10% > 8% cap

    // 2. PATCH in EN_COURS succeeds
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/sales/quotes/${v1.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        notes: "Offre mise à jour",
        version_lock: v1.version_lock
      }
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().notes).toBe("Offre mise à jour");

    // 3. Submit -> EN_VALIDATION
    const submitRes = await app.inject({
      method: "POST",
      url: `/api/sales/quotes/${v1.id}/submit`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(submitRes.statusCode).toBe(200);
    expect(submitRes.json().statut).toBe("EN_VALIDATION");

    // 4. Reject with mandatory MOTIF_REJET -> REJETE
    const rejectRes = await app.inject({
      method: "POST",
      url: `/api/sales/quotes/${v1.id}/reject`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif_rejet_id: REASON_REJET_ID,
        commentaire: "Réduire la remise à 5%"
      }
    });
    expect(rejectRes.statusCode).toBe(200);
    expect(rejectRes.json().statut).toBe("REJETE");

    // 5. PATCH on REJETE is forbidden (409 ERR-DEV-NOT-EDITABLE)
    const patchRejected = await app.inject({
      method: "PATCH",
      url: `/api/sales/quotes/${v1.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { notes: "Tentative illégale" }
    });
    expect(patchRejected.statusCode).toBe(409);
    expect(patchRejected.json().code).toBe("ERR-DEV-NOT-EDITABLE");

    // 6. Revise v1 -> v2 (EN_COURS)
    const reviseRes = await app.inject({
      method: "POST",
      url: `/api/sales/quotes/${v1.id}/revise`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(reviseRes.statusCode).toBe(201);
    const v2 = reviseRes.json();
    expect(v2.numero_devis).toBe("DEV-2026-00001");
    expect(v2.version_num).toBe(2);
    expect(v2.parent_devis_id).toBe(v1.id);
    expect(v2.statut).toBe("EN_COURS");

    // 7. Submit v2 & Validate v2 -> generates PriceList automatically
    await app.inject({
      method: "POST",
      url: `/api/sales/quotes/${v2.id}/submit`,
      headers: headersFor(TENANT_A, USER_A)
    });

    const validateRes = await app.inject({
      method: "POST",
      url: `/api/sales/quotes/${v2.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(validateRes.statusCode).toBe(200);
    const validated = validateRes.json();
    expect(validated.statut).toBe("VALIDE");
    expect(validated.client_snapshot).not.toBeNull();
    expect(validated.fiche_tarif_generee_id).toBeTruthy();

    // 8. PATCH on VALIDE is rejected (409 ERR-DEV-NOT-EDITABLE)
    const patchValidated = await app.inject({
      method: "PATCH",
      url: `/api/sales/quotes/${v2.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { notes: "Interdit" }
    });
    expect(patchValidated.statusCode).toBe(409);
    expect(patchValidated.json().code).toBe("ERR-DEV-NOT-EDITABLE");

    // 9. GET detail includes versions history [v2, v1]
    const detailRes = await app.inject({
      method: "GET",
      url: `/api/sales/quotes/${v2.id}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().versions).toHaveLength(2);

    // 10. GET PDF returns valid PDF binary
    const pdfRes = await app.inject({
      method: "GET",
      url: `/api/sales/quotes/${v2.id}/pdf`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfRes.rawPayload.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    // 11. Verify Kafka events published
    const eventTypes = eventPublisher.events.map((e) => e.event_type);
    expect(eventTypes).toContain("commercial.quote.created");
    expect(eventTypes).toContain("commercial.quote.submitted");
    expect(eventTypes).toContain("commercial.quote.rejected");
    expect(eventTypes).toContain("commercial.quote.validated");

    // 12. Strict cross-tenant isolation (Tenant B gets 404 on every endpoint)
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/sales/quotes/${v2.id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossGet.statusCode).toBe(404);

    const crossPdf = await app.inject({
      method: "GET",
      url: `/api/sales/quotes/${v2.id}/pdf`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossPdf.statusCode).toBe(404);

    const crossPricing = await app.inject({
      method: "POST",
      url: "/api/sales/pricing/resolve",
      headers: headersFor(TENANT_B, USER_B),
      payload: {
        client_id: CLIENT_1_ID,
        article_id: ART_1_ID,
        date_document: "2026-06-15",
        quantite: "1"
      }
    });
    expect(crossPricing.statusCode).toBe(404);
  });

  it("applies VAT suspension when certificate is valid and falls back to theoretical VAT when expired", async () => {
    const { app } = createFixture();

    const validSuspRes = await app.inject({
      method: "POST",
      url: "/api/sales/quotes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_SUSP_ID,
        date_devis: "2026-06-15",
        duree_validite_jours: 15,
        date_livraison_prevue: "2026-06-20",
        modalite_paiement_id: PAYMENT_TERM_ID,
        convertir_fiche_tarif: false,
        lignes: [
          {
            article_id: ART_1_ID,
            quantite: "1.000",
            prix_unitaire_ht: "100.000",
            discount_type: "PERCENT",
            taux_remise_pct: 0
          }
        ]
      }
    });
    expect(validSuspRes.statusCode).toBe(201);
    const qValid = validSuspRes.json();
    expect(qValid.vat_suspension_status).toBe("VALID");
    expect(qValid.total_tva).toBe("0.000");
    expect(qValid.total_tva_suspendue).toBe("19.190"); // 19% on (100 + 1 FODEC)

    const expiredSuspRes = await app.inject({
      method: "POST",
      url: "/api/sales/quotes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_SUSP_ID,
        date_devis: "2026-07-05",
        duree_validite_jours: 15,
        date_livraison_prevue: "2026-07-10",
        modalite_paiement_id: PAYMENT_TERM_ID,
        convertir_fiche_tarif: false,
        lignes: [
          {
            article_id: ART_1_ID,
            quantite: "1.000",
            prix_unitaire_ht: "100.000",
            discount_type: "PERCENT",
            taux_remise_pct: 0
          }
        ]
      }
    });
    expect(expiredSuspRes.statusCode).toBe(201);
    const qExpired = expiredSuspRes.json();
    expect(qExpired.vat_suspension_status).toBe("EXPIRED");
    expect(qExpired.total_tva).toBe("19.190");
    expect(qExpired.total_tva_suspendue).toBe("0.000");
  });
});
