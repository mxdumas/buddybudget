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

- [x] Le formulaire de Recharge propose la source : « Extérieur » par défaut ou « Budget courant », avec la Balance du Budget courant affichée.
- [x] Avec le Budget courant, un Transfert « Recharge du voyage » du montant en CAD (au Taux de la Recharge) se crée à la date de la Recharge.
- [x] Modifier la Recharge met le Transfert à jour ; la supprimer ou passer sa source à « Extérieur » le retire.
- [x] Les Recharges portent une étiquette de source dans la liste du Voyage.
- [x] Tests Vitest : Recharge en devise étrangère puisée dans le Budget courant, modification, changement de source, suppression.

## Answer

- Opérations (`operations.ts`) : `SaisieVoyage` porte une `source` facultative. Ajout : Recharge « extérieur » par défaut ou « budget » ; une source sur un Achat est refusée (erreur), une source inconnue aussi. Modification : la source change dans les deux sens ; absente, elle reste.
- Changer la devise d'une Recharge garde son Taux figé (comportement déjà en place pour toute entrée) : le montant CAD, et donc le Transfert, se recalcule avec ce Taux, jamais avec le Taux courant. Chaque entrée stocke son Taux même en CAD, donc CAD → devise étrangère reste possible.
- Le Transfert « Recharge du voyage » (`courant.ts`, `montantRecharge`) est arrondi au centime, comme il s'affiche : le Budget courant reste exact au centime (la Balance du Voyage compte toujours la Recharge sans arrondi ; l'écart sous le centime se résorbe dans l'arrondi du Retour). Test de bout en bout : 1000 − 20 − 300 − 69,44 + 222,99 = 833,55 $ exactement.
- Formulaire : choix de source (Extérieur par défaut), Balance du Budget courant (sans le Transfert de la Recharge modifiée), et avec « Budget courant » la Balance qui en résultera (`balanceApresRecharge`, au Taux courant pour une nouvelle, au Taux figé pour une modifiée), en avertissement si négative, sans bloquer.
- Le dialogue d'un Transfert « Recharge du voyage » dit qu'il suit sa Recharge et mène à l'onglet Voyage ou à la fiche d'archive (déjà en place, vérifié en E2E). L'étiquette de source existait déjà dans la liste du Voyage et la fiche d'archive.
- Schéma de stockage inchangé.

## Comments
