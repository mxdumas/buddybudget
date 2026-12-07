---
title: Rédaction du SPEC.md du Budget courant et des Voyages archivés
labels: [wayfinder:spec]
status: closed
assignee: claude:wayfinder
claimed-at: 2026-12-07T13:03:44Z
blocked-by: []
---

## Problem Statement

Rassembler les décisions BUD.01 à BUD.08 dans SPEC.md, la spec de l'app : le Budget courant, sa cohabitation avec un Voyage actif, les Voyages archivés, la protection des données et le format de stockage. Le résultat doit être prêt à découper en Livraisons. Les sections ci-dessous se remplissent pendant la rédaction, à partir des réponses des tickets, du GLOSSARY.md et de l'ADR 0001.

## Solution

[SPEC.md](../../../SPEC.md), réécrit en entier : il décrit le comportement de l'app (onglets, Budget courant, Voyage actif, Archives, Sauvegarde, format, migration, calculs, ordre de sortie). Les sections ci-dessous servent au découpage en Livraisons ; le comportement lui-même ne vit que dans SPEC.md.

## User Stories

Version Sauvegarde (sur le format v1) :

1. En tant que parent, je sauvegarde toutes les données dans un fichier que j'envoie vers Drive, pour ne pas perdre le budget si le téléphone l'efface.
2. En tant que parent, je restaure une Sauvegarde, après avoir vu sa date et son résumé, pour retrouver mes données sur un téléphone vidé ou neuf.
3. En tant que parent, un bandeau me rappelle de sauvegarder quand j'ai fait des changements et que ma dernière Sauvegarde a plus de 7 jours.
4. En tant que parent, je vois si le stockage est persistant.
5. En tant que parent, si l'app ne sait pas lire mes données, elle ne les écrase pas et me propose la Restauration.

Version 2 :

6. En tant que parent, mes données d'avant sont migrées sans rien faire : l'ancien Voyage devient le Voyage actif « Voyage USD », que je peux renommer puis terminer.
7. En tant que parent, je saisis le Solde de départ, les Achats et les Recharges du Budget courant, et je vois sa Balance.
8. En tant que parent, je crée un Voyage financé par un prélèvement sur le Budget courant et/ou un apport, et je vois le Prélèvement dans le Budget courant.
9. En tant que parent, je recharge un Voyage depuis l'extérieur ou depuis le Budget courant.
10. En tant que parent, je corrige le prélèvement ou une Recharge puisée dans le Budget courant, et le Transfert suit.
11. En tant que parent, je termine un Voyage : sa Balance revient au Budget courant, ou, si elle est négative, je choisis de reporter le déficit ou de le laisser au Voyage.
12. En tant que parent, je supprime un Voyage actif créé par erreur, et le Budget courant revient à ce qu'il serait sans lui.
13. En tant que parent, je consulte en lecture seule un Voyage archivé, son bilan et le sort de sa Balance.
14. En tant que parent, je passe d'un onglet à l'autre (Budget, Voyage, Archives), et j'ouvre la Sauvegarde depuis ⚙ sur chacun.

## Implementation Decisions

- **Modules profonds, purs et testés**, séparés de l'interface (`main.ts`) :
  - `format` : types de chaque version, chaîne de migrations vN → vN+1, point d'entrée `lire(json inconnu) → état courant | erreur` (version inconnue, version trop récente, illisible, v1 dont la devise locale n'est pas CAD).
  - `sauvegarde` : construire l'enveloppe, la lire (refus d'un `app` étranger), produire le résumé de la Restauration.
  - `budget` (étendu) : Balance du Budget courant, Balance et indicateurs d'un Voyage (le `summarize` actuel), bilan d'un Voyage archivé.
  - `operations` : actions sur l'état qui gardent les Transferts cohérents avec leur source (créer un Voyage, modifier le prélèvement, ajouter/modifier/supprimer une Recharge puisée dans le Budget courant, terminer avec le sort de la Balance, supprimer le Voyage actif). Chaque action rend un nouvel état complet, écrit d'un coup.
  - `rappel` : décider si le Rappel s'affiche, à partir de `buddybudget.device` et de la date du jour.
- **Un Transfert ne se stocke pas indépendamment de sa source** si cela évite de le désynchroniser : le choix (Transfert stocké et maintenu par `operations`, ou dérivé du Voyage) revient à la Livraison, tant que les règles de SPEC.md tiennent et que les Transferts d'un Voyage archivé ne changent plus.
- **`storage`** n'écrit que via `lire` : plus de repli sur un état vide quand la lecture échoue.
- **Ordre** : la version Sauvegarde (format, sauvegarde, rappel, écran ⚙, persist) sort et sert avant la version 2.

## Testing Decisions

- Tests unitaires Vitest sur les modules purs, comme `budget.test.ts` aujourd'hui ; l'interface ne se teste pas automatiquement.
- `format` : une v1 réelle (copie anonymisée du Voyage déjà utilisé, avec son Achat hors voyage) migre en v2 avec le bon nom, apport = Budget initial, Solde de départ à 0 et Balance inchangée ; `null` donne un état vide ; JSON invalide, version inconnue, version trop récente et v1 non-CAD sont refusés.
- `sauvegarde` : aller-retour enveloppe → `lire` pour la v1 et la v2 ; refus d'un fichier étranger.
- `budget` et `operations` : chaque mouvement de Transfert (prélèvement, Recharge du voyage, retour, déficit reporté, déficit laissé), la correction d'une source, la suppression d'un Voyage actif (Balance du Budget courant comme sans lui), une Balance de fin calculée au Taux de chaque entrée.
- `rappel` : jamais sauvegardé, moins de 7 jours, plus de 7 jours sans changement, fermé aujourd'hui, fin d'un Voyage, Restauration.

## Out of Scope

Voir `## Out of scope` de la Carte et `## Hors périmètre` de SPEC.md.

## Further Notes

- Ordre de sortie imposé : d'abord la version Sauvegarde, sur l'ancien format v1, avec l'enveloppe de BUD.08 ; puis la version qui migre (BUD.03, BUD.06).
- Le SPEC.md actuel décrit l'app d'un seul Voyage : il est à réécrire, pas à compléter.
- Précisions ajoutées pendant la rédaction, absentes des décisions : un Voyage se termine à tout moment, même avant la date de retour ; changer la source d'une Recharge en « Extérieur » retire son Transfert ; les Transferts sont datés du jour du mouvement (date de la Recharge pour une Recharge du voyage) ; une v1 dont la devise locale n'est pas CAD est refusée comme illisible.

## Answer

Rédigé le 2026-12-07. [SPEC.md](../../../SPEC.md) réécrit en entier à partir de BUD.01 à BUD.08, du GLOSSARY.md et de l'ADR 0001. Le Ticket porte les récits utilisateur, le découpage en modules et les tests, pour le découpage en Livraisons. Quatre précisions ajoutées en rédigeant sont listées sous Further Notes. Elles restent à valider par le parent.

## Comments
