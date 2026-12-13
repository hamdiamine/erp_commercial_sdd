# Glossaire Métier & Fiscal Tunisien

Référentiel normatif des termes métier, fiscaux et techniques utilisés dans les spécifications, les contrats API/Kafka et le code (`@repo/domain`).

## 1. Identité Entreprise & Monnaie

| Terme FR | Abréviation / Code technique | Définition exacte |
| :--- | :--- | :--- |
| **Matricule Fiscal** | `MF` / `tax_id` | Identifiant fiscal unique attribué par l'administration fiscale tunisienne (format standard : 7 chiffres + clé lettre + code TVA + code catégorie + numéro d'établissement, ex. `1234567/A/M/000`). Obligatoire sur toute facture légale. |
| **Registre National des Entreprises** | `RNE` / `rne_number` | Numéro d'immatriculation unique de l'entreprise auprès du RNE tunisien. Mention légale sur les documents commerciaux. |
| **Relevé d'Identité Bancaire** | `RIB` / `bank_rib` | Coordonnées bancaires tunisiennes à 20 chiffres utilisées pour les virements et affichées en pied de facture. |
| **Dinar Tunisien / Millimes** | `TND` / `millimes` | Devise officielle tunisienne subdivisée en **1 000 millimes** (3 décimales exactes, ex. `125.500 TND`). Tout montant financier est stocké en `Prisma.Decimal(18, 3)` ou en entier représentant des millimes. |

## 2. Fiscalité Tunisienne

| Terme FR | Abréviation / Code technique | Définition exacte |
| :--- | :--- | :--- |
| **Taxe sur la Valeur Ajoutée** | `TVA` / `vat_rate` | Taxe indirecte applicable sur le chiffre d'affaires. Taux tunisiens paramétrables par tenant : **0%**, **7%**, **13%**, **19%**. Calculée sur l'assiette TVA (Net HT + FODEC si applicable). |
| **Fonds de Développement de la Compétitivité** | `FODEC` / `fodec_rate` | Taxe sectorielle (généralement **1%**) calculée sur le montant Net HT des articles éligibles. **Règle fiscale TN :** le montant du FODEC est intégré dans la base de calcul (assiette) de la TVA (`Base TVA = Net HT + FODEC`). |
| **Timbre Fiscal** | `TIMBRE` / `stamp_duty` | Droit de timbre fixe et paramétrable (ex. `1.000 TND`) ajouté en pied de facture sur le total TTC, hors assiette TVA et hors remises. Exonérable selon le régime client (export, suspension). |
| **Suspension de TVA** | `SUSPENSION_TVA` / `vat_suspension` | Régime permettant à un client autorisé d'acheter en franchise de TVA (TVA ramenée à `0%`). Exige légalement l'enregistrement des références de la **décision de suspension** (numéro et date) et du **bon de commande visé** par le bureau de contrôle fiscal, imprimés sur la facture. |
| **Retenue à la Source** | `RS` / `withholding_tax` | *(V2)* Prélèvement fiscal opéré par le client lors du règlement d'une facture dépassant le seuil légal (taux paramétrables, ex. 1%, 1.5%, 3%, 10%, 15%) et donnant lieu à un certificat de retenue. |
| **Plateforme TEJ** | `TEJ` / `tej_export` | *(V2)* Plateforme électronique du Ministère des Finances tunisien dédiée à la déclaration et à l'émission des certificats de Retenue à la Source (export XML normé). |
| **El Fatoora / TEIF** | `TEIF` / `el_fatoora` | *(V3)* Norme nationale tunisienne de facturation électronique (Tunisian Electronic Invoice Format — XML signé) opérée par Tunisie TradeNet (TTN). |

## 3. Cycle Commercial & Règlements

| Terme FR | Abréviation / Code technique | Définition exacte |
| :--- | :--- | :--- |
| **Devis** | `DEVIS` / `QUOTE` | Proposition commerciale chiffrée sans impact comptable ni fiscal. Convertible en Bon de Livraison ou directement en Facture. |
| **Bon de Livraison** | `BL` / `DELIVERY_NOTE` | Document attestant la livraison physique des marchandises au client. Plusieurs BL d'un même client peuvent être regroupés sur une seule Facture (facturation groupée). |
| **Facture** | `FACTURE` / `INVOICE` | Pièce comptable et fiscale légale à numérotation séquentielle continue sans trou par exercice et par tenant. **Strictement immuable** une fois validée. |
| **Facture d'Avoir** | `AVOIR` / `CREDIT_NOTE` | Document fiscal d'annulation totale ou partielle lié à une Facture validée. **Seul moyen légal** de corriger, rembourser ou annuler une facture validée. |
| **Lettrage** | `LETTRAGE` / `reconciliation` | Opération d'affectation d'un ou plusieurs règlements (ou avoirs) à une ou plusieurs factures afin de suivre le solde payé, partiellement payé ou impayé. |
| **Paiement à la livraison** | `COD` / `CASH_ON_DELIVERY` | *(V4)* Mode de règlement e-commerce où le montant TTC de la commande est encaissé en espèces ou par chèque au moment de la remise du colis par le transporteur. |
