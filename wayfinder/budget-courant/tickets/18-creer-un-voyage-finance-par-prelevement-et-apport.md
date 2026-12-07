---
title: Créer un Voyage financé par prélèvement et apport
labels: [enhancement]
status: open
assignee: claude:orchestrateur
claimed-at: 2026-12-07T15:13:03Z
blocked-by: [BUD.15]
from: BUD.09
---

## What to build

Créer un Voyage avec un nom, une devise étrangère et un Budget initial fait d'un prélèvement sur le Budget courant et d'un apport. Voir [SPEC.md](../../../SPEC.md), « Créer un Voyage » et « Écran du Voyage actif ».

## Acceptance criteria

- [ ] Formulaire : nom obligatoire, dates, devise étrangère (USD, EUR), prélèvement (Balance disponible affichée), apport, Budget initial calculé en direct ; plus de choix de devise locale.
- [ ] Prélever plus que la Balance du Budget courant affiche la Balance qui en résultera, sans bloquer.
- [ ] Un prélèvement non nul crée un Transfert « Prélèvement » daté du jour.
- [ ] L'écran du Voyage montre « Budget initial : prélèvement + apport » avec Modifier ; changer le prélèvement met le Transfert à jour (créé, modifié ou retiré).
- [ ] Tests Vitest : création avec et sans prélèvement, modification du prélèvement jusqu'à 0.

## Answer

## Comments
