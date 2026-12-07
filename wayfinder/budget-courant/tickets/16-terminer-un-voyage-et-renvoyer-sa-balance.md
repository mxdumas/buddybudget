---
title: Terminer un Voyage et renvoyer sa Balance
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T14:53:45Z
blocked-by: [BUD.15]
from: BUD.09
---

## What to build

Terminer le Voyage actif sans rien perdre : sa Balance revient au Budget courant par un Transfert, et il devient un Voyage archivé. Introduit l'affichage des Transferts dans le Budget courant. Voir [SPEC.md](../../../SPEC.md), « Terminer un Voyage », « Budget courant » et « Calculs ».

## Acceptance criteria

- [x] Le bouton « Terminer le voyage » revient ; le dialogue montre la Balance du Voyage en CAD, calculée au Taux de chaque entrée.
- [x] Balance positive ou nulle : Transfert « Retour de la Balance », avec la Balance du Budget courant avant → après.
- [x] Balance négative : choix obligatoire entre « Déficit reporté » (Transfert négatif) et laisser le déficit au Voyage (aucun Transfert).
- [x] Le Voyage archivé garde sa date d'archivage et le sort de sa Balance ; retour à l'onglet Budget ; le Rappel de sauvegarde s'affiche tout de suite.
- [x] Les Transferts apparaissent dans la liste du Budget courant avec ⇄, le nom du Voyage et le mouvement ; les toucher ouvre un dialogue qui explique qu'ils suivent leur Voyage.
- [x] Tests Vitest : retour positif, déficit reporté, déficit laissé ; Balance du Budget courant avec Transferts.

## Answer

- Opération pure `terminerVoyage(etat, { maintenant, sort })` dans `src/operations.ts` : Balance CAD par `balanceVoyage` (Taux propre de chaque entrée), Voyage poussé en fin d'`archived` avec `archivedAt`, `outcome`, `transferred` ; `trip` à `null`. Refus : aucun Voyage actif, date invalide, Balance négative sans sort, sort de déficit pour une Balance non négative.
- Arrondi : la Balance est arrondie au centime (`auCentime`, par Intl, donc exactement comme `money` l'affiche : 1,005 → 1,01) avant tout. `transferred` vaut le montant affiché dans le dialogue, et le Budget courant augmente exactement de ce montant. Une Balance de −0,004 $ s'affiche 0,00 $ et revient comme une Balance nulle (aucun choix demandé). Les entrées ne sont jamais arrondies ; le schéma ne change pas.
- Dialogue : Balance du Voyage en CAD ; « avant → après » calculé en appliquant réellement `terminerVoyage` puis `balanceBudget`, pour ne jamais annoncer autre chose que ce qui s'écrit. Déficit : deux radios sans défaut, Terminer inactif tant que rien n'est choisi (et l'opération refuse de toute façon).
- `main.ts` : `terminerLeVoyage` écrit, puis seulement si l'écriture a réussi `forcerRappel()` et retour à l'onglet Budget. Les Transferts Retour / Déficit reporté viennent de `courant.ts` (déjà en place) ; « Ouvrir le voyage » mène aux Archives en attendant BUD.17. `aDesDonnees` compte déjà un Voyage archivé.
- Détail : sur l'écran du Voyage actif, après la date de retour, « Voyage terminé. » devient « Retour passé. », pour ne pas le confondre avec la fin du Voyage.

## Comments
