---
title: Créer un Voyage financé par prélèvement et apport
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T15:13:03Z
blocked-by: [BUD.15]
from: BUD.09
---

## What to build

Créer un Voyage avec un nom, une devise étrangère et un Budget initial fait d'un prélèvement sur le Budget courant et d'un apport. Voir [SPEC.md](../../../SPEC.md), « Créer un Voyage » et « Écran du Voyage actif ».

## Acceptance criteria

- [x] Formulaire : nom obligatoire, dates, devise étrangère (USD, EUR), prélèvement (Balance disponible affichée), apport, Budget initial calculé en direct ; plus de choix de devise locale.
- [x] Prélever plus que la Balance du Budget courant affiche la Balance qui en résultera, sans bloquer.
- [x] Un prélèvement non nul crée un Transfert « Prélèvement » daté du jour.
- [x] L'écran du Voyage montre « Budget initial : prélèvement + apport » avec Modifier ; changer le prélèvement met le Transfert à jour (créé, modifié ou retiré).
- [x] Tests Vitest : création avec et sans prélèvement, modification du prélèvement jusqu'à 0.

## Answer

Livré : opérations pures `creerVoyage`, `modifierFinancement` et `renommerVoyage` (operations.ts), plus `balanceDisponible` et `balanceApresPrelevement` (courant.ts) pour l'avertissement. Le formulaire de création complet remplace la création minimale de BUD.14. L'écran du Voyage actif a une carte « Budget initial : prélèvement + apport » avec Modifier.

Choix notables :
- Le Budget initial peut valoir 0 (prélèvement et apport ≥ 0 chacun, comme le dit la SPEC) : un Voyage financé ensuite par des Recharges reste possible.
- Un retour le jour du départ est permis (Voyage d'un jour). Les dates passent par `estJour`, maintenant exporté de jour.ts.
- Le Transfert « Prélèvement » reste dérivé de `withdrawal` à `createdAt`. Modifier le financement ne touche jamais `createdAt` : un prélèvement remis à 0 puis relevé réapparaît à sa date d'origine.
- La « Balance disponible » (création et Modifier) est la Balance du Budget courant sans le prélèvement du Voyage actif. L'avertissement donne la Balance qui en résultera dès qu'elle passe sous 0 après arrondi, sans bloquer.
- Le renommage et le Taux passent par des opérations pures (`renommerVoyage`, `modifierTaux`). Leurs dialogues font `preventDefault()`, ne se ferment qu'en cas de succès et affichent une alerte en cas de refus (Taux ≤ 0 compris). Dans le dialogue du Taux, « Récupérer » puis « Enregistrer » donne `manual: false` ; une frappe repasse à `manual: true`.
- Taux à la création : changer de devise vide le champ, et `required` bloque la création jusqu'à la réponse ou une saisie manuelle. Un jeton de requête et le drapeau `saisiMain` empêchent une réponse périmée, ou arrivée après une frappe, d'écraser le Taux. Les champs de Taux ont `step="any"` sans `min`.
- Un brouillon du formulaire de création reste en mémoire du module : un nouveau rendu, par exemple au retour sur l'onglet, le réinjecte. Il est effacé à la création réussie, à l'annulation ou dès qu'un Voyage est actif.
- Le format de stockage ne change pas.

## Comments
