---
title: Schéma de stockage et versionnage du format
labels: [wayfinder:grilling]
status: open
assignee: claude:wayfinder
claimed-at: 2026-12-07T13:00:18Z
blocked-by: [BUD.07]
---

## Question

Comment s'organisent les données dans le localStorage, et comment versionne-t-on leur format ?

- Une seule clé (tout l'état) ou plusieurs (Budget courant, Voyage actif, archives) ?
- Où vit le numéro de version du format, et comment s'enchaînent les migrations (v1 → v2 → …) ?
- Le format d'une Sauvegarde est-il exactement l'état stocké, ou une enveloppe autour de lui ?
- Faut-il un ADR ?

## Context

Contraintes déjà décidées. Migration automatique au premier lancement, sans jamais effacer l'ancienne clé `buddybudget.trip` (BUD.03). On garde le localStorage (BUD.06). Une Sauvegarde contient toute l'app, versionnée, et une Restauration accepte toute version passée et passe par la même migration (BUD.06). Le modèle et les flux sont décrits dans BUD.01, BUD.02 et BUD.04. Un Voyage archivé ne change plus après la fin ; seul un Voyage actif peut être supprimé, avec ses Transferts (BUD.07).

## Answer

## Comments
