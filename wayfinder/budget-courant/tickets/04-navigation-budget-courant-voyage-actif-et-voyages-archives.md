---
title: "Navigation : Budget courant, Voyage actif et Voyages archivés"
labels: [wayfinder:prototype]
status: open
assignee: claude:wayfinder
claimed-at: 2026-12-06T20:33:54Z
blocked-by: [BUD.01, BUD.02]
---

## Question

Comment passe-t-on du Budget courant au Voyage actif et aux Voyages archivés, et à quoi ressemblent ces écrans ?

- Le Budget courant est l'écran par défaut : comment le Voyage actif s'y signale-t-il et s'ouvre-t-il ?
- Le dialogue de création d'un Voyage, avec le choix de la source de l'argent.
- La liste des Voyages archivés et la vue en lecture seule d'un Voyage archivé (bilan, entrées).

Prototype jetable sur mobile à lier comme asset.

## Context

Écran actuel : un seul Voyage (src/main.ts). Archivage retenu : consultation en lecture seule dans l'app, sans export.

## Answer

## Comments

- 2026-12-06 (issu de BUD.02) : écrans à couvrir. Création : champs prélèvement et apport, devise étrangère seule (devise locale fixée à CAD). Recharge dans un Voyage : choix de la source (Extérieur / Budget courant). Fin : question sur le report du déficit si la Balance est négative. Budget courant : affichage des Transferts, distincts des Achats et des Recharges, et non modifiables.
