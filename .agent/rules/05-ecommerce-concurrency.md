# Règle 05 — Concurrence E-Commerce & Sécurité Storefront (V4)

## Applicabilité
- Cette règle s'applique au module E-Commerce V4 (`apps/storefront` et routes publiques associées).

## Anti-Overselling & Stock Réservé
- Toute réservation ou décrémentation de stock issue d'une commande web s'exécute dans une **transaction atomique avec verrouillage** (`SELECT ... FOR UPDATE` en PostgreSQL ou verrou distribué Redis).
- La disponibilité respecte strictement la formule :
  `Stock Disponible = Stock Physique - Stock Réservé`
- Toute réservation de stock en attente de paiement porte une durée d'expiration (**TTL**) au-delà de laquelle le stock réservé est automatiquement libéré.

## Sécurité & Idempotence des Webhooks de Paiement
- Concerne les prestataires tunisiens intégrés (ClicToPay, Konnect, Flouci, Paymee).
- Vérification obligatoire de la **signature cryptographique** (HMAC / secret fournisseur) avant tout traitement du payload.
- Contrôle strict d'**idempotence** via une clé unique persistée avant toute création de facture, mise à jour de commande ou enregistrement de règlement.

## Séparation stricte des contrats API
- L'API publique Storefront (`specs/04-contracts/openapi-storefront-v4.yaml`) est strictement isolée de l'API interne ERP (`specs/04-contracts/openapi-erp-v1.yaml`).
- Interdiction absolue d'exposer dans les réponses Storefront des champs internes ERP : prix d'achat, CUMP, marges, remises fournisseurs ou données appartenant à d'autres clients/comptes.
