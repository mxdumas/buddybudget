---
title: Terminer un Voyage et renvoyer sa Balance
labels: [enhancement]
status: open
assignee: claude:orchestrateur
claimed-at: 2026-12-07T14:53:45Z
blocked-by: [BUD.15]
from: BUD.09
---

## What to build

Terminer le Voyage actif sans rien perdre : sa Balance revient au Budget courant par un Transfert, et il devient un Voyage archivé. Introduit l'affichage des Transferts dans le Budget courant. Voir [SPEC.md](../../../SPEC.md), « Terminer un Voyage », « Budget courant » et « Calculs ».

## Acceptance criteria

- [ ] Le bouton « Terminer le voyage » revient ; le dialogue montre la Balance du Voyage en CAD, calculée au Taux de chaque entrée.
- [ ] Balance positive ou nulle : Transfert « Retour de la Balance », avec la Balance du Budget courant avant → après.
- [ ] Balance négative : choix obligatoire entre « Déficit reporté » (Transfert négatif) et laisser le déficit au Voyage (aucun Transfert).
- [ ] Le Voyage archivé garde sa date d'archivage et le sort de sa Balance ; retour à l'onglet Budget ; le Rappel de sauvegarde s'affiche tout de suite.
- [ ] Les Transferts apparaissent dans la liste du Budget courant avec ⇄, le nom du Voyage et le mouvement ; les toucher ouvre un dialogue qui explique qu'ils suivent leur Voyage.
- [ ] Tests Vitest : retour positif, déficit reporté, déficit laissé ; Balance du Budget courant avec Transferts.

## Answer

## Comments
