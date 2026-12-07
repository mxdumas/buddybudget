---
title: Sauvegarder toutes les données
labels: [enhancement]
status: open
assignee: claude:orchestrateur
claimed-at: 2026-12-07T13:18:26Z
blocked-by: [BUD.10]
from: BUD.09
---

## What to build

Écran Sauvegarde ouvert par une icône ⚙ en haut de l'écran, avec le bouton Sauvegarder, la date de la dernière Sauvegarde et l'état du stockage persistant. Voir [SPEC.md](../../../SPEC.md), « Sauvegarde (écran ⚙) » et « Stockage persistant », et l'[ADR 0001](../../../docs/adr/0001-format-de-stockage-cle-versionnee-et-sauvegarde-en-enveloppe.md) pour l'enveloppe et `buddybudget.device`.

Sort sur le format v1, dans la version Sauvegarde.

## Acceptance criteria

- [ ] Un module pur `sauvegarde` construit l'enveloppe `{ app: "buddybudget", savedAt, data }`, `data` étant l'état stocké tel quel (l'ancien Voyage ou `null`).
- [ ] Sauvegarder ouvre la feuille de partage Android avec le fichier `buddybudget-AAAA-MM-JJ.json` ; sans partage de fichiers, ou s'il échoue, le fichier se télécharge.
- [ ] Une Sauvegarde réussie (partage ou téléchargement) enregistre sa date dans `buddybudget.device`, hors des données ; l'écran ⚙ l'affiche.
- [ ] À chaque lancement, `navigator.storage.persist()` est appelé tant que `persisted()` est faux, sans invite ; l'écran ⚙ affiche l'état en une ligne.
- [ ] Tests Vitest : l'enveloppe relue par `lire` redonne les mêmes données (Voyage et `null`).

## Answer

## Comments
