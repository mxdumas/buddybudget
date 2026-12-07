---
title: Lecture sûre des données au lancement
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T13:08:35Z
blocked-by: []
from: BUD.09
---

## What to build

Remplacer la lecture actuelle de `buddybudget.trip`, qui repart à vide sur une donnée illisible (et l'écrase ensuite), par le point d'entrée unique `lire(json inconnu)` de l'ADR 0001, encore limité à la v1. C'est la base de la version Sauvegarde, qui sort avant la migration : voir [SPEC.md](../../../SPEC.md), « Données et format » et « Ordre de sortie ».

L'app garde son comportement actuel (un seul Voyage, sur `buddybudget.trip`) : seule la lecture change.

## Acceptance criteria

- [x] Un module pur `format` expose `lire(json inconnu)` qui rend l'état v1 (un Voyage ou `null`) ou une erreur typée : illisible, version inconnue, version trop récente.
- [x] Au lancement, une donnée illisible n'est jamais écrite par-dessus : l'app affiche un écran d'erreur, sans rien enregistrer (le bouton Restaurer arrive avec BUD.12).
- [x] Tests Vitest : un Voyage v1 réel (anonymisé, avec un Achat hors voyage) est lu tel quel ; absence de clé → `null` ; JSON invalide et objet sans forme de Voyage → erreur ; objet avec un `version` inconnu → erreur.

## Answer

- `src/format.ts`, module pur : `lire(donnee: unknown)` prend une valeur déjà parsée (contenu d'une clé, ou plus tard le `data` d'une Sauvegarde) et rend `{ ok: true, version, etat }` (version source avant migration ; état : un Voyage ou `null`) ou `{ ok: false, erreur }` avec `illisible`, `version-inconnue` ou `version-trop-recente` (et sa version). `lireTexte(string | null)` parse la valeur brute du localStorage (clé absente → `null`, JSON invalide → illisible).
- Extensible sans réécrire `lire` : un valideur par version et une table de migrations n → n+1, qui peuvent échouer (arrêt au premier échec, pour le refus d'un Voyage non CAD en v1 → v2). La version rendue laisse le lanceur ouvrir le parcours de migration au lieu de migrer en silence ; la v2 ajoutera son valideur, la migration 1 → 2, et montera `VERSION_COURANTE`. Pas de champ `version` = v1 ; une version entière > courante = trop récente ; tout autre `version` (texte, non entier, ≤ 0, ou `1` explicite, que la v1 ne porte jamais) = inconnue.
- La v1 est validée champ par champ (types et devises, pas les plages de valeurs), pour qu'une donnée écrite par l'app actuelle passe toujours.
- `storage.ts` : `loadTrip()` rend la lecture, ou `stockage-inaccessible` si `getItem` lève (on ne sait pas si des données sont là) ; `saveTrip()` refuse d'écrire (exception) tant qu'une lecture n'a pas réussi. `deverrouillerEcriture()`, pas encore utilisée, servira à la Restauration (BUD.12) après un `lire` réussi du fichier. `main.ts` : en cas d'échec, écran « Lecture impossible » avec le message de l'erreur, sans rendu, taux ni écouteurs ; un emplacement `#restaurer` attend BUD.12.
- Tests : 29 dans `src/format.test.ts`, 4 sur le verrou d'écriture dans `src/storage.test.ts` (localStorage simulé par `vi.stubGlobal`). Pas de vérification dans un vrai navigateur (pas d'affichage dans l'environnement).

## Comments
