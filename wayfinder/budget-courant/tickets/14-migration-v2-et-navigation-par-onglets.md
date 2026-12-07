---
title: Migration v2 et navigation par onglets
labels: [enhancement]
status: open
assignee:
blocked-by: [BUD.11, BUD.12, BUD.13]
from: BUD.09
---

## What to build

Le premier pas de la version 2 : le format v2, la migration v1 → v2 et la navigation par onglets. Voir [SPEC.md](../../../SPEC.md), « Navigation », « Données et format » et « Migration v1 → v2 ».

Ne doit se déployer qu'après que le parent a fait une Sauvegarde avec la version Sauvegarde (BUD.10 à BUD.13).

## Acceptance criteria

- [ ] `format` ajoute la v2 (Budget courant, Voyage actif, Voyages archivés) et la migration v1 → v2 ; `lire` rend toujours la version courante ; les données vivent dans `buddybudget.data` ; `buddybudget.trip` n'est jamais effacée.
- [ ] Migration : Solde de départ 0 ; l'ancien Voyage devient le Voyage actif « Voyage <devise étrangère> », apport = Budget initial, prélèvement = 0, Recharges de source « Extérieur », entrées intactes ; une v1 dont la devise locale n'est pas CAD est refusée comme illisible.
- [ ] Une Sauvegarde v1 restaurée passe par la même migration.
- [ ] Trois onglets en bas : Budget (par défaut, Balance du Budget courant et Solde de départ), Voyage (l'écran actuel du Voyage, avec son nom modifiable ; état vide sans Voyage actif), Archives (liste vide). Point sur l'onglet Voyage quand un Voyage est actif. ⚙ et Rappel visibles sur les trois onglets.
- [ ] Le bouton « Terminer le voyage » qui efface tout est retiré tant que BUD.16 n'est pas livré.
- [ ] Tests Vitest : migration du Voyage réel (Balance inchangée, nom « Voyage USD »), de `null`, refus d'une v1 non-CAD.

## Answer

## Comments
