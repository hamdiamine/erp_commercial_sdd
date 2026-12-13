# Règle 03 — Précision Fiscale Tunisienne & Immuabilité Légale

## Précision monétaire (Millimes — TND)
- Tous les montants en Dinars Tunisiens (TND) sont stockés et calculés avec exactement **3 décimales (millimes)** via `Prisma.Decimal` ou des entiers exprimés en millimes.
- Interdiction stricte d'utiliser `float`, `double` ou l'arithmétique `number` JavaScript pour tout calcul de prix unitaire, remise, FODEC, TVA, Timbre fiscal, Retenue à la Source ou total TTC.

## Source unique de calcul (`@repo/fiscal-tn`)
- Tous les calculs fiscaux (HT, remises, FODEC, assiette TVA, TVA, suspension TVA, Timbre fiscal, Retenue à la Source, Net à payer, montant en lettres) passent exclusivement par le moteur pur dans `packages/fiscal-tn` (`@repo/fiscal-tn`, ré-exportable par `@repo/domain`).
- Interdiction absolue de dupliquer des formules fiscales dans `apps/erp-web`, `apps/storefront` ou les contrôleurs backend.
- Toute évolution du moteur fiscal doit être validée contre les vecteurs de test JSON dans `specs/04-contracts/test-vectors-fiscal.json`.

## Immuabilité légale des factures
- Une facture validée est **strictement immuable** : interdiction de créer ou d'exposer des endpoints `PUT`, `PATCH` ou `DELETE` permettant de modifier ou supprimer une facture validée.
- Toute annulation ou correction comptable/fiscale d'une facture validée s'effectue exclusivement par l'émission d'une **Facture d'Avoir** liée.
