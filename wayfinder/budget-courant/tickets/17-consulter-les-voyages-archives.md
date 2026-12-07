---
title: Consulter les Voyages archivés
labels: [enhancement]
status: open
assignee: claude:orchestrateur
claimed-at: 2026-12-07T15:02:16Z
blocked-by: [BUD.16]
from: BUD.09
---

## What to build

L'onglet Archives : la liste des Voyages archivés et leur fiche en lecture seule. Voir [SPEC.md](../../../SPEC.md), « Voyages archivés (onglet Archives) ».

## Acceptance criteria

- [x] Liste du plus récent au plus ancien : nom, dates, Balance finale, nombre d'entrées.
- [x] Fiche en lecture seule : bandeau « archivé le … · lecture seule », bilan (Budget initial, Recharges, Achats, Balance finale), sort de la Balance, entrées non touchables, retour par « ‹ Voyages archivés ».
- [x] Aucune action ne modifie, supprime ou rouvre un Voyage archivé.
- [x] Depuis le dialogue d'un Transfert d'un Voyage archivé (BUD.16), on ouvre sa fiche.
- [x] Tests Vitest : bilan d'un Voyage archivé.

## Answer

Livré : onglet Archives (`src/ecran-archives.ts`) avec la liste (du plus récent au plus ancien, tri sur l'instant `archivedAt`) et la fiche en lecture seule ; bilan pur et testé dans `src/archives.ts` (`bilanArchive`, `archivesRecentes`).

Choix notables :
- **Balance finale** = `auCentime(balanceVoyage(archive))`, le calcul même de `terminerVoyage` : égale à `transferred` pour `revenue` et `deficit-reporte` (testé), jamais −0. Le sort affiche le `transferred` stocké (le montant réellement passé au Budget courant) ; pour `deficit-laisse`, le déficit calculé.
- **« −0,00 $ » supprimé partout** : `money` formate avec `signDisplay: "negative"` (le signe ne s'affiche que si le montant arrondi est négatif ; `tsconfig` reçoit `ES2023.Intl` pour le typage). Le rouge suit le même arrondi (`auCentime(x) < 0`) sur la Balance du Voyage actif et du Budget courant.
- **Aucune écriture** : l'écran ne reçoit ni `appliquer` ni `persister` ; la fiche ouverte est un état d'écran dans `main.ts` (jamais stocké). Les entrées n'ont aucun gestionnaire de clic. Toucher l'onglet Archives ramène à la liste.
- Le dialogue d'un Transfert d'un Voyage archivé ouvre directement sa fiche.
- Les dates d'un Voyage archivé portent l'année (les archives couvrent plusieurs années).

## Comments
