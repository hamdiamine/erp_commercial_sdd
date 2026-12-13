# Règle Métier — Moteur de Calcul Fiscal Tunisien (`@repo/fiscal-tn`)

- **Statut :** Normatif (Source unique de vérité fiscale V1)
- **Package cible :** `packages/fiscal-tn` (`@repo/fiscal-tn`, ré-exportable par `@repo/domain`)
- **Consommateurs :** `apps/commercial-service` (calculs persistés et validation légale) et `apps/erp-web` (aperçu temps réel des documents)
- **Contrat de validation associé :** [test-vectors-fiscal.json](../04-contracts/test-vectors-fiscal.json)
- **Références :** [glossary-tn.md](../00-constitution/glossary-tn.md), [03-tn-fiscal-precision.md](../../.agent/rules/03-tn-fiscal-precision.md), [01-tenants-auth/spec.md](../03-features/phase-1-mvp/01-tenants-auth/spec.md)

---

## 1. Objectif & Principes Inviolables

Ce document spécifie de manière mathématique, déterministe et sans ambiguïté le moteur de calcul fiscal tunisien pour les documents commerciaux V1 (`QUOTE`, `DELIVERY_NOTE`, `INVOICE`, `CREDIT_NOTE`).

1. **Zéro virgule flottante :** Aucune opération arithmétique `IEEE-754` (`float`, `double`, opérateurs `/`, `*` sur `number` flottant JavaScript) n'est tolérée pour les montants, quantités ou taux. Tous les calculs intermédiaires s'effectuent en **arithmétique entière exacte (`BigInt`)**.
2. **Source unique de calcul :** `apps/commercial-service` et `apps/erp-web` exécutent la **même fonction pure** issue de `@repo/fiscal-tn`. Aucune formule fiscale ne doit être dupliquée côté API ou UI.
3. **Déterminisme absolu :** Pour une entrée identique, la sortie est strictement identique au millime près, indépendamment du fuseau horaire, de la locale système ou du runtime (Node.js ou navigateur).
4. **Isolation Multi-Tenant & Cohérence Exercice Fiscal :**
   - Les paramètres fiscaux (devise `TND`, taux FODEC par défaut, montant du timbre fiscal, codes/taux TVA) sont portés par chaque `Tenant` (cf. `Tenant.default_currency = 'TND'` dans [01-tenants-auth/spec.md](../03-features/phase-1-mvp/01-tenants-auth/spec.md)).
   - Avant d'enregistrer ou de valider un document, `commercial-service` vérifie que `document_date` appartient à un exercice fiscal (`FiscalYear`) au statut `OPEN` (`start_date <= document_date <= end_date`) du `tenant_id` courant. Le moteur `@repo/fiscal-tn` reste pur et agnostique de la base de données.

---

## 2. Unités, Types de Représentation & Règle d'Arrondi

### 2.1 Représentation exacte des grandeurs

| Grandeur | Type logique | Unité & Échelle | Exemples | Contraintes de validation |
| :--- | :--- | :--- | :--- | :--- |
| **Montant monétaire** | `Millimes` (`number` entier sûr) | Millimes de TND (`1 TND = 1 000 millimes`) | `1.000 TND` → `1000`<br>`12.345 TND` → `12345` | `Number.isSafeInteger(v)` et `v >= 0` |
| **Taux (TVA, FODEC, Remise %)** | `BasisPoints` (`number` entier sûr) | Points de base (`1 % = 100 bp`, échelle $10^4$) | `19 %` → `1900`<br>`13 %` → `1300`<br>`7 %` → `700`<br>`1 %` → `100`<br>`7.5 %` → `750` | `Number.isSafeInteger(v)` et `0 <= v <= 10_000` |
| **Quantité** | `DecimalQuantityString` (`string`) | Chaîne décimale exacte, jusqu'à 3 décimales (convertie en millièmes `BigInt` échelle $10^3$) | `"3"` → `3000n`<br>`"2.5"` → `2500n`<br>`"2.333"` → `2333n` | Regex `/^\d+(\.\d{1,3})?$/`, valeur strictement `> 0` |
| **Date calendaire** | `IsoDateString` (`string`) | Date ISO sans heure ni fuseau (`YYYY-MM-DD`) | `"2026-06-15"` | Date grégorienne valide (ex. `2026-02-30` rejetée) |

> **Conversion quantité → millièmes (`toMilliQuantity`) :**
> Soit une chaîne validée `"I"` ou `"I.F"` où `F` a entre 1 et 3 chiffres. On complète `F` à droite avec des zéros jusqu'à 3 chiffres (`F_pad = F.padEnd(3, "0")`), puis :
> $$Q_{\text{milli}} = \text{BigInt}(I) \times 1000n + \text{BigInt}(F_{\text{pad}})$$

### 2.2 Règle d'arrondi : *Half-Up* (*Half Away From Zero*)

Tous les arrondis au millime suivent la règle **Half-Up** (demi-millime exact `0.5` toujours arrondi vers l'entier supérieur en valeur absolue) :

Pour un quotient rationnel exact $\frac{N}{D}$ avec $N \in \mathbb{Z}_{\ge 0}$ et $D \in \mathbb{Z}_{> 0}$ :

$$\operatorname{halfUp}(N, D) = \left\lfloor \frac{2N + D}{2D} \right\rfloor$$

En arithmétique entière `BigInt` (division entière tronquée vers zéro pour des opérandes positifs) :

```ts
function halfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new Error("Denominator must be strictly positive");
  }
  if (numerator >= 0n) {
    return (numerator * 2n + denominator) / (2n * denominator);
  }
  const abs = -numerator;
  return -((abs * 2n + denominator) / (2n * denominator));
}
```

**Exemples normatifs d'arrondi :**
- `12.4` millimes (`124 / 10`) → `12` millimes
- `12.5` millimes (`125 / 10`) → `13` millimes
- `12.6` millimes (`126 / 10`) → `13` millimes

### 2.3 Granularité d'arrondi (Ligne vs Pied de Document)

| Étape de calcul | Niveau d'arrondi | Justification comptable & fiscale TN |
| :--- | :--- | :--- |
| Montant HT brut ligne | **Arrondi par ligne** | Chaque ligne imprimée sur facture affiche un HT brut exact en millimes. |
| Remise ligne & HT Net ligne | **Arrondi par ligne** | `HT Net = HT Brut - Remise` est exact ligne par ligne. |
| FODEC ligne | **Arrondi par ligne** | Le FODEC dépend de l'éligibilité de chaque article et entre dans l'assiette TVA de la ligne. |
| Assiette TVA ligne | **Exacte** (`HT Net + FODEC`) | Somme exacte de deux entiers en millimes. |
| **TVA totale par taux (`vat_breakdown`)** | **Arrondi sur l'assiette agrégée par taux en pied de document** | Standard ERP tunisien et El Fatoora (TEIF) : garantit que pour chaque taux du tableau récapitulatif en pied de facture, `TVA = halfUp(Base_Agrégée × Taux)` sans dérive cumulée multi-lignes. |
| TVA ligne (`line_vat_millimes`) | **Indicative** (arrondie par ligne) | Fournie pour l'affichage détaillé ligne à ligne ; **ne sert pas** à sommer `total_vat_millimes`. |

---

## 3. Cascade Exacte de Calcul

### 3.1 Évaluation de la Suspension / Exonération de TVA (niveau document)

Avant de calculer les lignes, le moteur évalue l'éligibilité à la **Suspension de TVA** à partir de `customer.vat_suspension` et `document_date` :

1. Si `customer.vat_suspension` est `null` ou `undefined` :
   - `applied = false`, `reason = "NONE"`, `certificate_number = null`.
2. Si `customer.vat_suspension` est présent :
   - Validation préalable : `certificate_number.trim().length > 0` et `valid_from <= valid_until` (sinon erreur de validation).
   - Comparaison lexicographique exacte des dates ISO `YYYY-MM-DD` (bornes incluses) :
     - Si `document_date < valid_from` → `applied = false`, `reason = "NOT_YET_VALID"`.
     - Si `document_date > valid_until` → `applied = false`, `reason = "EXPIRED"`.
     - Si `valid_from <= document_date <= valid_until` → **`applied = true`**, `reason = "VALID"`.

Lorsque `applied = true` :
- Le taux effectif de TVA appliqué à chaque ligne est forcé à `0` (`effective_vat_rate_bps = 0`).
- Le taux théorique de chaque ligne (`theoretical_vat_rate_bps = line.vat_rate_bps`), la TVA théorique et la TVA suspendue totale restent calculés et exposés pour la traçabilité comptable et les mentions légales obligatoires (numéro d'attestation + référence du bon de commande visé).
- **Note importante :** La suspension de TVA n'exonère pas automatiquement du FODEC ni du Timbre Fiscal ; ces exonérations sont contrôlées explicitement par `customer.fodec_exempt` et `customer.stamp_duty_exempt`.

---

### 3.2 Calcul de chaque ligne $i \in \{1, \dots, n\}$

Soit la ligne $i$ avec `quantity` ($Q_{\text{milli}}$), `unit_price_ht_millimes` ($P_i$), `discount`, `fodec_applicable`, `vat_code` et `vat_rate_bps` ($r^{\text{th}}_i$).

#### Étape 1 — Montant HT Brut
$$HT^{\text{brut}}_i = \operatorname{halfUp}\left(Q_{\text{milli}, i} \times P_i,\; 1000\right)$$

#### Étape 2 — Remise ligne & HT Net
- Si `discount` absent ou `discount.type === "NONE"` :
  $$R_i = 0$$
- Si `discount.type === "PERCENT"` (taux $d_i \in [0, 10\,000]$ bp) :
  $$R_i = \operatorname{halfUp}\left(HT^{\text{brut}}_i \times d_i,\; 10\,000\right)$$
- Si `discount.type === "FIXED"` (montant fixe $f_i$ en millimes, avec contrainte $0 \le f_i \le HT^{\text{brut}}_i$) :
  $$R_i = f_i$$

Dans tous les cas :
$$HT^{\text{net}}_i = HT^{\text{brut}}_i - R_i$$

#### Étape 3 — FODEC (1 % standard, paramétrable par tenant)
Le FODEC s'applique à la ligne $i$ **si et seulement si** :
$$\text{fodec\_applied}_i = (\text{line.fodec\_applicable} === \text{true}) \;\land\; (\text{customer.fodec\_exempt} === \text{false}) \;\land\; (\text{tenant\_config.fodec\_rate\_bps} > 0)$$

- Si $\text{fodec\_applied}_i = \text{true}$ (taux $r_{\text{fodec}} = \text{tenant\_config.fodec\_rate\_bps}$) :
  $$FODEC_i = \operatorname{halfUp}\left(HT^{\text{net}}_i \times r_{\text{fodec}},\; 10\,000\right)$$
- Sinon :
  $$FODEC_i = 0 \quad (\text{et } \text{fodec\_rate\_bps} = 0)$$

#### Étape 4 — Assiette TVA (Règle fiscale tunisienne)
En fiscalité tunisienne, le FODEC fait partie intégrante de la base imposable à la TVA :
$$BaseTVA_i = HT^{\text{net}}_i + FODEC_i$$

#### Étape 5 — Taux de TVA effectif & montants TVA indicatifs ligne
$$r^{\text{eff}}_i = \begin{cases} 0 & \text{si } \text{vat\_suspension.applied} = \text{true} \\ r^{\text{th}}_i & \text{sinon} \end{cases}$$

$$TVA^{\text{ligne}}_i = \operatorname{halfUp}\left(BaseTVA_i \times r^{\text{eff}}_i,\; 10\,000\right)$$
$$TVA^{\text{th,ligne}}_i = \operatorname{halfUp}\left(BaseTVA_i \times r^{\text{th}}_i,\; 10\,000\right)$$
$$TTC^{\text{ligne}}_i = BaseTVA_i + TVA^{\text{ligne}}_i$$

---

### 3.3 Agrégation en Pied de Document & Ventilation TVA

#### Étape 6 — Totaux HT et FODEC
$$TotalHT^{\text{brut}} = \sum_{i=1}^{n} HT^{\text{brut}}_i \qquad TotalRemise = \sum_{i=1}^{n} R_i$$
$$TotalHT^{\text{net}} = \sum_{i=1}^{n} HT^{\text{net}}_i \qquad TotalFODEC = \sum_{i=1}^{n} FODEC_i$$
$$TotalBaseTVA = TotalHT^{\text{net}} + TotalFODEC$$

#### Étape 7 — Ventilation TVA par code taxe (`vat_breakdown[]`)
Les lignes sont regroupées par clé composite `(vat_code, theoretical_vat_rate_bps, effective_vat_rate_bps)`.

Pour chaque groupe $g$ :
$$BaseTVA_g = \sum_{i \in g} BaseTVA_i$$
$$TVA_g = \operatorname{halfUp}\left(BaseTVA_g \times r^{\text{eff}}_g,\; 10\,000\right)$$
$$TVA^{\text{th}}_g = \operatorname{halfUp}\left(BaseTVA_g \times r^{\text{th}}_g,\; 10\,000\right)$$

**Tri déterministe de `vat_breakdown[]` :**
1. `effective_vat_rate_bps` décroissant (`1900`, `1300`, `700`, `0`)
2. En cas d'égalité (ex. suspension de TVA où tous les taux effectifs sont à `0`), `theoretical_vat_rate_bps` décroissant
3. En cas d'égalité, `vat_code` par ordre lexicographique croissant (`ASC`).

**Totaux TVA document :**
$$TotalTVA = \sum_{g} TVA_g \qquad TotalTVA^{\text{th}} = \sum_{g} TVA^{\text{th}}_g$$
$$TotalTVA^{\text{suspendue}} = TotalTVA^{\text{th}} - TotalTVA$$

#### Étape 8 — Droit de Timbre Fiscal (`stamp_duty_millimes`)
Le droit de timbre fiscal est un montant fixe paramétrable par tenant (`tenant_config.stamp_duty_millimes`, ex. `1000` millimes = `1.000 TND`), **appliqué au plus une seule fois par document** et **jamais soumis au FODEC ni à la TVA**.

Règle d'applicabilité selon `document_type` :

| `document_type` | Timbre appliqué (`stamp_duty_applied`) | Montant `stamp_duty_millimes` |
| :--- | :--- | :--- |
| `QUOTE` (Devis) | `false` | `0` |
| `DELIVERY_NOTE` (Bon de Livraison) | `false` | `0` |
| `INVOICE` (Facture) | `true` ssi `!customer.stamp_duty_exempt && tenant_config.stamp_duty_millimes > 0` | `tenant_config.stamp_duty_millimes` si appliqué, sinon `0` |
| `CREDIT_NOTE` (Avoir) | Voir section 4 ci-dessous | Voir section 4 ci-dessous |

#### Étape 9 — Net à Payer TTC
$$TotalTTC = TotalHT^{\text{net}} + TotalFODEC + TotalTVA + Timbre$$

---

## 4. Règles des Avoirs (`CREDIT_NOTE`)

Conformément à la règle d'immuabilité légale ([03-tn-fiscal-precision.md](../../.agent/rules/03-tn-fiscal-precision.md)), une facture validée n'est jamais modifiée ni supprimée ; toute annulation ou correction passe par une **Facture d'Avoir** (`CREDIT_NOTE`).

1. **Symétrie mathématique exacte :**
   - Les lignes de l'avoir suivent strictement les étapes 1 à 7 ci-dessus.
   - Tous les montants dans `FiscalDocumentResult` sont retournés en **entiers positifs** (représentant la valeur faciale imprimée sur l'avoir) accompagnés de `accounting_sign = -1` (contre `accounting_sign = 1` pour `QUOTE`, `DELIVERY_NOTE` et `INVOICE`).
   - L'impact comptable signé sur le solde client est donc `accounting_sign * total_ttc_millimes`.
   - Pour un avoir total reprenant à l'identique les lignes, le profil fiscal et la date/attestation de la facture d'origine, la symétrie est garantie au millime près : `Facture.total_ttc - AvoirTotal.total_ttc === 0`.

2. **Traitement du Droit de Timbre Fiscal sur Avoir (`credit_note_options`) :**
   `credit_note_options` est **obligatoire** lorsque `document_type === "CREDIT_NOTE"` (et interdit pour les autres types) :
   - **Détermination du flag effectif `effective_refund_stamp_duty` :**
     - Si `credit_note_options.refund_stamp_duty` est explicitement fourni (`true` ou `false`), **sa valeur fait foi** (sauf si `tenant_config.stamp_duty_millimes === 0`).
     - Sinon (valeur par défaut omise/`undefined`) :
       - **Avoir total (`credit_note_type === "FULL"`) :** `true` si `original_stamp_duty_charged === true`, sinon `false`.
       - **Avoir partiel (`credit_note_type === "PARTIAL"`) :** `false` par défaut (le droit de timbre reste acquis sur la facture d'origine).
   - **Montant appliqué :**
     - Si `effective_refund_stamp_duty === true && tenant_config.stamp_duty_millimes > 0` → `stamp_duty_applied = true`, `stamp_duty_millimes = tenant_config.stamp_duty_millimes`.
     - Sinon → `stamp_duty_applied = false`, `stamp_duty_millimes = 0`.

---

## 5. Signature TypeScript Pure Cible (`@repo/fiscal-tn`)

Le package `packages/fiscal-tn` (`@repo/fiscal-tn`) ne possède **aucune dépendance runtime** (pas de Prisma, pas d'API Node.js, pas de DOM) afin d'être importé à l'identique par `apps/commercial-service` et `apps/erp-web`.

```ts
export type Millimes = number;
export type BasisPoints = number;
export type DecimalQuantityString = string;
export type IsoDateString = string;

export type DocumentType = "QUOTE" | "DELIVERY_NOTE" | "INVOICE" | "CREDIT_NOTE";
export type CreditNoteType = "FULL" | "PARTIAL";
export type DiscountType = "NONE" | "PERCENT" | "FIXED";
export type VatSuspensionReason = "NONE" | "VALID" | "EXPIRED" | "NOT_YET_VALID";

export interface VatSuspensionInput {
  certificate_number: string;
  purchase_order_ref?: string;
  valid_from: IsoDateString;
  valid_until: IsoDateString;
}

export interface CustomerFiscalProfileInput {
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension?: VatSuspensionInput | null;
}

export interface TenantFiscalConfigInput {
  currency: "TND";
  fodec_rate_bps: BasisPoints;
  stamp_duty_millimes: Millimes;
}

export interface LineDiscountInput {
  type: DiscountType;
  value: number; // 0 si NONE ; BasisPoints (0..10000) si PERCENT ; Millimes (>= 0) si FIXED
}

export interface FiscalLineInput {
  line_id: string;
  quantity: DecimalQuantityString;
  unit_price_ht_millimes: Millimes;
  discount?: LineDiscountInput;
  fodec_applicable: boolean;
  vat_code: string;
  vat_rate_bps: BasisPoints;
}

export interface CreditNoteOptionsInput {
  credit_note_type: CreditNoteType;
  original_stamp_duty_charged: boolean;
  refund_stamp_duty?: boolean;
}

export interface FiscalDocumentInput {
  document_type: DocumentType;
  document_date: IsoDateString;
  tenant_config: TenantFiscalConfigInput;
  customer: CustomerFiscalProfileInput;
  credit_note_options?: CreditNoteOptionsInput;
  lines: readonly FiscalLineInput[];
}

export interface FiscalLineResult {
  line_id: string;
  quantity: DecimalQuantityString;
  unit_price_ht_millimes: Millimes;
  gross_ht_millimes: Millimes;
  discount_millimes: Millimes;
  net_ht_millimes: Millimes;
  fodec_applied: boolean;
  fodec_rate_bps: BasisPoints;
  fodec_millimes: Millimes;
  vat_base_millimes: Millimes;
  vat_code: string;
  theoretical_vat_rate_bps: BasisPoints;
  effective_vat_rate_bps: BasisPoints;
  line_vat_millimes: Millimes;
  theoretical_line_vat_millimes: Millimes;
  line_ttc_millimes: Millimes;
}

export interface VatBreakdownItem {
  vat_code: string;
  theoretical_vat_rate_bps: BasisPoints;
  effective_vat_rate_bps: BasisPoints;
  vat_base_millimes: Millimes;
  vat_millimes: Millimes;
  theoretical_vat_millimes: Millimes;
}

export interface VatSuspensionResult {
  applied: boolean;
  reason: VatSuspensionReason;
  certificate_number: string | null;
  purchase_order_ref: string | null;
}

export interface FiscalDocumentTotals {
  total_gross_ht_millimes: Millimes;
  total_discount_millimes: Millimes;
  total_net_ht_millimes: Millimes;
  total_fodec_millimes: Millimes;
  total_vat_base_millimes: Millimes;
  total_vat_millimes: Millimes;
  total_theoretical_vat_millimes: Millimes;
  total_suspended_vat_millimes: Millimes;
  stamp_duty_millimes: Millimes;
  total_ttc_millimes: Millimes;
}

export interface FiscalDocumentResult {
  document_type: DocumentType;
  document_date: IsoDateString;
  currency: "TND";
  accounting_sign: 1 | -1;
  vat_suspension: VatSuspensionResult;
  stamp_duty_applied: boolean;
  lines: FiscalLineResult[];
  vat_breakdown: VatBreakdownItem[];
  totals: FiscalDocumentTotals;
}

export function calculateDocumentTotals(
  input: FiscalDocumentInput
): FiscalDocumentResult;
```

---

## 6. Erreurs de Validation Déterministes (`FiscalCalculationError`)

Toute entrée invalide doit lever une instance de `FiscalCalculationError` portant un `code` machine explicite (permettant la traduction i18n FR/AR côté UI sans texte en dur) :

| Code d'erreur | Condition de déclenchement |
| :--- | :--- |
| `UNSUPPORTED_CURRENCY` | `tenant_config.currency !== "TND"` (en V1) |
| `EMPTY_LINES` | `lines.length === 0` |
| `DUPLICATE_LINE_ID` | Deux lignes partagent le même `line_id` |
| `INVALID_DATE` | `document_date`, `valid_from` ou `valid_until` n'est pas une date ISO `YYYY-MM-DD` valide |
| `INVALID_SUSPENSION_CERT` | `certificate_number` vide ou `valid_from > valid_until` |
| `INVALID_QUANTITY` | `quantity` ne respecte pas `/^\d+(\.\d{1,3})?$/` ou vaut `0` |
| `INVALID_MILLIMES` | Montant non entier sûr, négatif ou dépassant `Number.MAX_SAFE_INTEGER` |
| `INVALID_BASIS_POINTS` | Taux non entier sûr ou hors `[0, 10_000]` |
| `DISCOUNT_EXCEEDS_GROSS` | Remise fixe `discount.value > gross_ht_millimes` |
| `MISSING_CREDIT_NOTE_OPTIONS` | `document_type === "CREDIT_NOTE"` sans `credit_note_options` |
| `UNEXPECTED_CREDIT_NOTE_OPTIONS` | `credit_note_options` fourni alors que `document_type !== "CREDIT_NOTE"` |
