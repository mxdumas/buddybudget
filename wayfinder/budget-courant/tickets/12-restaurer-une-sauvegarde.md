---
title: Restaurer une Sauvegarde
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T13:33:39Z
blocked-by: [BUD.10, BUD.11]
from: BUD.09
---

## What to build

Restaurer une Sauvegarde depuis l'écran ⚙, et depuis l'écran d'erreur de lecture de BUD.10. Voir [SPEC.md](../../../SPEC.md), « Sauvegarde (écran ⚙) ».

## Acceptance criteria

- [x] Restaurer ouvre un sélecteur de fichier ; le fichier passe par la lecture de l'enveloppe puis par `lire`.
- [x] Avant de remplacer, l'app affiche la date du fichier et un résumé ; la confirmation propose « Sauvegarder d'abord » (facultatif).
- [x] La Restauration remplace toutes les données, sans fusion, et compte comme un changement dans `buddybudget.device`.
- [x] Un fichier invalide, étranger (`app` ≠ `buddybudget`) ou d'une version inconnue est refusé sans rien toucher ; une version plus récente que l'app est refusée avec « Mettez l'app à jour ».
- [x] L'écran d'erreur de lecture (BUD.10) propose Restaurer.
- [x] Tests Vitest : refus d'un JSON étranger, d'une version trop récente ; résumé d'une Sauvegarde v1.

## Answer

Restaurer depuis l'écran ⚙ et depuis l'écran d'erreur de lecture (sauf stockage inaccessible). Le module pur `src/restauration.ts` prépare tout avant de toucher aux données : lecture du fichier (`lireSauvegarde`, donc enveloppe puis `lire`), résumé prêt pour la v2 (`budgetCourant`, `voyagesArchives`), messages de refus. Le sélecteur n'a pas de filtre d'extension. `storage.restaurer` remplace tout (en v1, « aucun Voyage » retire `buddybudget.trip`, comme l'écriture normale ; la confirmation le dit), lève le verrou, et garde une copie de données illisibles sous `buddybudget.trip.illisible` avant de les remplacer (documenté dans SPEC.md et l'ADR 0001) ; depuis une erreur « version trop récente », la confirmation dit que mettre l'app à jour d'abord est la bonne voie. Une enveloppe dont `savedAt` n'est pas une date est refusée comme étrangère. `rafraichirTaux` (src/rates.ts) n'applique pas un Taux récupéré si une Restauration a remplacé le Voyage pendant l'attente. `buddybudget.device` reçoit le marqueur `dernierChangement` (avec `aChangeDepuisSauvegarde`, pour BUD.13). « Sauvegarder d'abord » n'est offert que hors écran d'erreur.

## Comments
