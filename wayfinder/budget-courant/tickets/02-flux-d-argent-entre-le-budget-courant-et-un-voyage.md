---
title: Flux d'argent entre le Budget courant et un Voyage
labels: [wayfinder:grilling]
status: closed
assignee: claude:wayfinder
claimed-at: 2026-12-06T20:25:12Z
blocked-by: [BUD.01]
---

## Question

Comment l'argent circule-t-il entre le Budget courant et un Voyage ?

- À la création du Voyage : on demande s'il part d'un montant prélevé sur le Budget courant et/ou d'un montant ajouté pour le voyage. Comment ces deux sources apparaissent-elles dans le Voyage (Budget initial unique, deux lignes distinctes) et dans le Budget courant ?
- Une Recharge pendant le Voyage : vient-elle du Budget courant ou de l'extérieur, et faut-il le demander ?
- À la fin : la Balance revient au Budget courant. Et si elle est négative (dépassement) : le Budget courant absorbe-t-il le déficit ?
- Pendant le Voyage, le Budget courant reste-t-il utilisable (dépenses à la maison) ?

## Context

Décidé (2026-12-06) : un Voyage cohabite avec le Budget courant ; à sa création on choisit la source (Budget courant et/ou montant ajouté) ; à la fin, sa Balance revient au Budget courant.

## Answer

Décidé le 2026-12-06 (interrogatoire). Termes mis à jour dans GLOSSARY.md (Transfert, Voyage, Budget initial, Devise locale, Recharge, Balance).

- **Création** : deux sources, un prélèvement sur le Budget courant et/ou un apport extérieur. Le Voyage n'affiche qu'un seul **Budget initial** (prélèvement + apport), mais il garde en mémoire la part prélevée, à titre d'information.
- **Transfert** : nouveau type d'entrée, inscrit dans le Budget courant et lié à son Voyage, distinct d'un Achat et d'une Recharge. Il couvre trois mouvements : le prélèvement à la création, une Recharge du Voyage puisée dans le Budget courant, le retour de la Balance à la fin. Balance du Budget courant = Solde de départ + Recharges − Achats ± Transferts.
- **Un Transfert suit sa source** : on ne peut ni le modifier ni le supprimer depuis le Budget courant. Corriger le prélèvement du Voyage, ou modifier ou supprimer une Recharge puisée dans le Budget courant, met le Transfert à jour.
- **Recharge pendant le Voyage** : on choisit sa source, « Extérieur » par défaut ou « Budget courant ». Avec le Budget courant, un Transfert du même montant en CAD s'y crée.
- **Fin du Voyage** : on renvoie la Balance en CAD, calculée avec le Taux propre à chaque entrée, et non reconvertie au Taux du jour. Une Balance positive revient toujours au Budget courant. Une Balance négative déclenche une question au parent : reporter le déficit sur le Budget courant (Transfert négatif), ou le laisser au Voyage archivé, auquel cas le Budget courant ne bouge pas.
- **Cohabitation** : le Budget courant reste pleinement utilisable pendant un Voyage actif.
- **Devise locale** : fixée à CAD pour le Budget courant comme pour tout Voyage. À la création d'un Voyage, on ne choisit plus que la devise étrangère, ce qui change le SPEC actuel. Aucune conversion entre les deux poches.

## Comments
