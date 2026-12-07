---
title: "Achats, Recharges et Solde de départ du Budget courant"
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T14:43:23Z
blocked-by: [BUD.14]
from: BUD.09
---

## What to build

Rendre le Budget courant utilisable : Achats, Recharges, Solde de départ, et date modifiable partout. Voir [SPEC.md](../../../SPEC.md), « Budget courant (onglet Budget) » et « Achat et Recharge dans un Voyage ».

## Acceptance criteria

- [x] + Achat et + Recharge dans l'onglet Budget : montant en CAD, note facultative, date (aujourd'hui par défaut, modifiable), sans devise ni Taux.
- [x] Liste du plus récent au plus ancien ; toucher une entrée permet de la modifier ou de la supprimer ; le Solde de départ ferme la liste et se modifie en le touchant (zéro et négatif admis).
- [x] Balance du Budget courant en CAD, en rouge si négative.
- [x] Dans un Voyage, la date d'un Achat ou d'une Recharge devient modifiable (aujourd'hui par défaut).
- [x] Tests Vitest : Balance du Budget courant (Solde de départ + Recharges − Achats).

## Answer

Livré : onglet Budget complet (+ Achat, + Recharge, modification et suppression avec confirmation, Solde de départ éditable, dialogue des Transferts), et date modifiable pour les entrées d'un Voyage.

Choix notables :
- `src/operations.ts`, module pur : `ajouterEntreeBudget`, `modifierEntreeBudget`, `supprimerEntreeBudget`, `modifierSoldeDepart`. Chaque opération rend un nouvel état (le Voyage et les Archives sont partagés, pas copiés) et lève une erreur sur une saisie invalide (montant ≤ 0 ou non fini, date illisible, id inconnu ou déjà pris) : rien ne s'écrit. L'écran Budget ne mute jamais l'état ; `main.ts` reçoit le nouvel état et l'écrit.
- `jour.ts` : `dateSaisie(jour, ancienne?)` stocke un jour choisi à midi local (`instantDuJour`) ; à la modification, un jour inchangé garde l'instant d'origine (l'ordre ne bouge pas pour rien, et une entrée v1 garde son heure). `jourDuChamp` affiche une date stockée comme son jour local.
- Tri : à instant égal (plusieurs saisies le même jour, toutes à midi), la dernière saisie passe en premier (liste inversée puis tri stable). Même règle dans la liste du Voyage.
- Les dates des listes (Budget et Voyage) s'affichent sans l'heure : un jour choisi vaut midi, l'heure n'aurait pas de sens.
- « Ouvrir le voyage » : onglet Voyage si le Transfert vient du Voyage actif ; onglet Archives pour un Voyage archivé, en attendant sa fiche (BUD.17).
- Les Achats et Recharges d'un Voyage passent aussi par des opérations pures (`ajouterEntreeVoyage`, `modifierEntreeVoyage`, `supprimerEntreeVoyage`) : Taux courant à l'ajout, Taux figé, type et source gardés à la modification. Une saisie refusée laisse le dialogue ouvert, avec la saisie.
- `npm test` fixe le fuseau (`TZ=America/Montreal`) pour que les tests de dates soient reproductibles.
- Le Solde de départ refuse un champ vide (0 doit être saisi), admet zéro et négatif.
- Aucun changement de schéma.

Tests : Vitest (Balance, opérations immuables, `dateSaisie`/`jourDuChamp`, tri stable) et parcours Chromium headless (BUD.14 et BUD.15) au vert.

## Comments
