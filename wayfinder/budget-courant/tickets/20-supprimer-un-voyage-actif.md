---
title: Supprimer un Voyage actif
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T15:38:59Z
blocked-by: [BUD.18]
from: BUD.09
---

## What to build

Supprimer un Voyage actif créé par erreur. Voir [SPEC.md](../../../SPEC.md), « Supprimer un Voyage actif ».

## Acceptance criteria

- [x] Un bouton « Supprimer le voyage » sur l'écran du Voyage actif.
- [x] La confirmation donne le nombre d'entrées et propose de faire une Sauvegarde d'abord.
- [x] Le Voyage disparaît avec tous ses Transferts ; il ne va pas dans les Archives.
- [x] Tests Vitest : la Balance du Budget courant après suppression égale celle d'avant la création du Voyage.

## Answer

- `supprimerVoyage(etat)` (operations.ts) : `trip` devient `null`, Budget courant et Archives partagés tels quels ; refus sans Voyage actif. Aucune opération ne supprime un Voyage archivé. Tests : `src/suppression.test.ts` (Balance d'avant la création retrouvée après prélèvement, Recharges puisées dans le Budget et Achats ; Archives intactes ; refus ; immutabilité ; relecture par `lire`).
- Écran : bouton « Supprimer le voyage » sous « Terminer », rouge sans fond. Confirmation : nom, nombre d'entrées, « il ne va pas dans les Archives », Budget courant avant → après, « Sauvegarder d'abord » facultatif (même geste que l'écran ⚙ ; bouton et branchement mis en commun avec la Restauration dans `src/sauver-avant.ts`). Après la suppression : onglet Budget ; le changement est noté comme toute écriture du parent (pas de Rappel forcé, contrairement à la fin d'un Voyage).
- Dialogues et Taux écrit en fond : les écrans passent désormais une opération `(etat) => nouvelEtat` à `ctx.appliquer` (ainsi qu'à `terminer` et `supprimer`), que main.ts calcule sur l'état courant au moment de l'enregistrement, ferme le dialogue puis écrit. `rafraichirTaux` ne modifie plus le Voyage en place : il rend le dernier état avec le Taux (`modifierTaux`), et abandonne si le Voyage a changé d'id ou de devise pendant l'attente. Terminer et Supprimer vérifient que le Voyage visé est toujours le Voyage actif.
- Revue : `rafraichirTaux` rend aussi `perime` si le Taux du Voyage a changé pendant l'attente (valeur, date, à la main) : un Taux saisi à la main n'est plus écrasé. `appliquer` rend vrai si l'écriture a réussi ; la création ne ferme son formulaire et n'efface son brouillon qu'alors. Le dialogue « Modifier » du Taux, enregistré sans avoir été touché, se ferme sans rien écrire (un Taux récupéré en fond reste). `esc` sur le détail de « Sauvegarder d'abord ».
- Schéma inchangé.

## Comments
