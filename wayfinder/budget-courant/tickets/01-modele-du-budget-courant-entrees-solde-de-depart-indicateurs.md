---
title: "Modèle du Budget courant : entrées, solde de départ, indicateurs"
labels: [wayfinder:grilling]
status: closed
assignee: claude:wayfinder
claimed-at: 2026-12-06T20:09:03Z
blocked-by: []
---

## Question

Que contient le Budget courant, et qu'est-ce que l'écran en montre ?

- Quelles entrées : réutilise-t-on Achat et Recharge, ou faut-il d'autres mots (Dépense, Revenu, Allocation récurrente) ?
- Comment démarre-t-il : un solde de départ saisi une fois ? Ce solde peut-il être négatif ?
- Une seule devise (CAD) ou une devise par entrée, avec Taux (un achat en ligne en USD) ?
- Sans période, le Reste/jour n'a plus de sens : quel indicateur remplace-t-il (le solde seul, les dépenses du mois en cours) ?
- Catégories : toujours hors périmètre ?

## Context

Destination fixée (2026-12-06) : le Budget courant est un solde continu en devise locale (CAD), sans période, toujours présent. Voir GLOSSARY.md.

## Answer

Décidé le 2026-12-06 (interrogatoire). Termes mis à jour dans GLOSSARY.md.

- **Entrées** : on réutilise **Achat** et **Recharge**, définis désormais pour les deux contextes. Pas de nouveau mot (Dépense, Revenu).
- **Pas de récurrence** : l'enfant n'a ni revenu ni dépense récurrents. Tout se saisit à la main ; pas d'Allocation récurrente.
- **Solde de départ** : un concept distinct, saisi une fois, modifiable ensuite, sans contrainte de signe (zéro ou négatif admis). C'est le pendant du Budget initial d'un Voyage.
- **Devise** : le Budget courant est en devise locale (CAD) seulement. Ses entrées n'ont ni champ devise ni Taux ; un achat en USD se saisit au montant prélevé en CAD.
- **Balance** : le même mot dans les deux contextes. Dans le Budget courant : Solde de départ + Recharges − Achats. En rouge si elle est négative.
- **Indicateurs** : la Balance seule. Pas de budget mensuel, pas de total du mois, pas de Reste/jour : « on roule tout en balance ».
- **Date d'une entrée** : aujourd'hui par défaut, modifiable. Cela vaut aussi dans un Voyage, ce qui change le SPEC actuel (où la date est automatique).
- **Modifier / supprimer** : comme dans un Voyage. **Catégories** : toujours hors périmètre.

## Comments
