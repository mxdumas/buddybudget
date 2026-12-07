---
title: Rappel de sauvegarde
labels: [enhancement]
status: open
assignee: claude:orchestrateur
claimed-at: 2026-12-07T13:50:44Z
blocked-by: [BUD.11]
from: BUD.09
---

## What to build

Le bandeau qui invite à sauvegarder. Voir [SPEC.md](../../../SPEC.md), « Rappel de sauvegarde ». Le déclenchement à la fin d'un Voyage vient avec BUD.16 (la fin actuelle efface tout).

## Acceptance criteria

- [ ] Toute écriture des données marque « changé depuis » dans `buddybudget.device`.
- [ ] Le bandeau s'affiche quand les données ont changé depuis la dernière Sauvegarde et que celle-ci a plus de 7 jours ou n'a jamais eu lieu ; il mène à l'écran ⚙.
- [ ] Le bandeau se ferme jusqu'au lendemain.
- [ ] La décision d'afficher vit dans un module pur `rappel` ; tests Vitest : jamais sauvegardé, moins de 7 jours, plus de 7 jours sans changement, plus de 7 jours avec changement, fermé aujourd'hui, Restauration.

## Answer

## Comments
