---
title: Lecture sûre des données au lancement
labels: [enhancement]
status: open
assignee: claude:orchestrateur
claimed-at: 2026-12-07T13:08:35Z
blocked-by: []
from: BUD.09
---

## What to build

Remplacer la lecture actuelle de `buddybudget.trip`, qui repart à vide sur une donnée illisible (et l'écrase ensuite), par le point d'entrée unique `lire(json inconnu)` de l'ADR 0001, encore limité à la v1. C'est la base de la version Sauvegarde, qui sort avant la migration : voir [SPEC.md](../../../SPEC.md), « Données et format » et « Ordre de sortie ».

L'app garde son comportement actuel (un seul Voyage, sur `buddybudget.trip`) : seule la lecture change.

## Acceptance criteria

- [ ] Un module pur `format` expose `lire(json inconnu)` qui rend l'état v1 (un Voyage ou `null`) ou une erreur typée : illisible, version inconnue, version trop récente.
- [ ] Au lancement, une donnée illisible n'est jamais écrite par-dessus : l'app affiche un écran d'erreur, sans rien enregistrer (le bouton Restaurer arrive avec BUD.12).
- [ ] Tests Vitest : un Voyage v1 réel (anonymisé, avec un Achat hors voyage) est lu tel quel ; absence de clé → `null` ; JSON invalide et objet sans forme de Voyage → erreur ; objet avec un `version` inconnu → erreur.

## Answer

## Comments
