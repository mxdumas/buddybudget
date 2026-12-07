---
title: Recharger un Voyage depuis le Budget courant
labels: [enhancement]
status: open
assignee: claude:orchestrateur
claimed-at: 2026-12-07T15:23:53Z
blocked-by: [BUD.18]
from: BUD.09
---

## What to build

Une Recharge de Voyage peut puiser dans le Budget courant. Voir [SPEC.md](../../../SPEC.md), « Achat et Recharge dans un Voyage ».

## Acceptance criteria

- [ ] Le formulaire de Recharge propose la source : « Extérieur » par défaut ou « Budget courant », avec la Balance du Budget courant affichée.
- [ ] Avec le Budget courant, un Transfert « Recharge du voyage » du montant en CAD (au Taux de la Recharge) se crée à la date de la Recharge.
- [ ] Modifier la Recharge met le Transfert à jour ; la supprimer ou passer sa source à « Extérieur » le retire.
- [ ] Les Recharges portent une étiquette de source dans la liste du Voyage.
- [ ] Tests Vitest : Recharge en devise étrangère puisée dans le Budget courant, modification, changement de source, suppression.

## Answer

## Comments
