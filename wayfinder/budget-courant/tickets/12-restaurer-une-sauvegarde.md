---
title: Restaurer une Sauvegarde
labels: [enhancement]
status: open
assignee: claude:orchestrateur
claimed-at: 2026-12-07T13:33:39Z
blocked-by: [BUD.10, BUD.11]
from: BUD.09
---

## What to build

Restaurer une Sauvegarde depuis l'écran ⚙, et depuis l'écran d'erreur de lecture de BUD.10. Voir [SPEC.md](../../../SPEC.md), « Sauvegarde (écran ⚙) ».

## Acceptance criteria

- [ ] Restaurer ouvre un sélecteur de fichier ; le fichier passe par la lecture de l'enveloppe puis par `lire`.
- [ ] Avant de remplacer, l'app affiche la date du fichier et un résumé ; la confirmation propose « Sauvegarder d'abord » (facultatif).
- [ ] La Restauration remplace toutes les données, sans fusion, et compte comme un changement dans `buddybudget.device`.
- [ ] Un fichier invalide, étranger (`app` ≠ `buddybudget`) ou d'une version inconnue est refusé sans rien toucher ; une version plus récente que l'app est refusée avec « Mettez l'app à jour ».
- [ ] L'écran d'erreur de lecture (BUD.10) propose Restaurer.
- [ ] Tests Vitest : refus d'un JSON étranger, d'une version trop récente ; résumé d'une Sauvegarde v1.

## Answer

## Comments
