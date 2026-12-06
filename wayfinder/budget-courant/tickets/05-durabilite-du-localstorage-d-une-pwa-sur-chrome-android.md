---
title: Durabilité du localStorage d'une PWA sur Chrome Android
labels: [wayfinder:research]
status: open
assignee: claude:research
claimed-at: 2026-12-06T20:19:03Z
blocked-by: []
---

## Question

Sur un cellulaire Android, quand Chrome efface-t-il les données d'une PWA installée (localStorage, IndexedDB), et qu'est-ce qui les protège ?

- Quels événements effacent le stockage : manque d'espace (éviction), données du navigateur vidées, désinstallation de la PWA, mise à jour du service worker, mode « best-effort » contre mode « persistent » ?
- `navigator.storage.persist()` : protège-t-il le localStorage ou seulement IndexedDB et Cache ? Une PWA installée l'obtient-elle sans invite ? Que garantit-il, et que ne garantit-il pas ?
- Quels moyens simples permettent de sauvegarder et de restaurer hors du navigateur : télécharger un fichier JSON, Web Share API avec un fichier, File System Access API (disponible sur Android ?), et comment réimporter le fichier ?
- Le localStorage reste-t-il un choix sensé pour un historique permanent, ou faut-il passer à IndexedDB ?

## Context

Le Budget courant est permanent (BUD.01) : son historique ne doit jamais se perdre. L'app est une PWA hors ligne hébergée sur GitHub Pages ; ses données vivent dans le localStorage, clé `buddybudget.trip` (src/budget.ts, src/main.ts). Un seul utilisateur, un seul téléphone Android, aucun serveur. Sources de confiance : MDN, web.dev, developer.chrome.com, les specs WHATWG Storage.

## Answer

## Comments
