---
title: Schéma de stockage et versionnage du format
labels: [wayfinder:grilling]
status: closed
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

Décidé avec le parent le 2026-12-07 (interrogatoire). Détail et options écartées : [ADR 0001](../../../docs/adr/0001-format-de-stockage-cle-versionnee-et-sauvegarde-en-enveloppe.md).

- **Une seule clé** `buddybudget.data` pour tout l'état (Budget courant, Voyage actif, Voyages archivés), réécrite en entier : un Transfert s'écrit d'un coup.
- **Version dans la valeur** : champ entier `version`. La v1 est l'ancien `buddybudget.trip`, sans champ `version` ; le nouveau format est la v2.
- **Migrations enchaînées** vN→vN+1, fonctions pures, jamais retirées. Un seul point d'entrée `lire(json inconnu) → état courant`, pour le lancement et pour la Restauration.
- **Filets** : `buddybudget.trip` n'est jamais effacée ; avant toute migration future en place, l'ancienne valeur est copiée sous `buddybudget.data.v<N>`, et seule la plus récente est gardée.
- **Sauvegarde = enveloppe fixe** `{ app: "buddybudget", savedAt, data: <état tel quel> }`. La version se lit dans `data` ; pour la v1, `data` est l'ancien Voyage ou `null`. La version Sauvegarde, qui sort la première, produit déjà cette enveloppe.
- **Données de l'appareil à part** dans `buddybudget.device` (dernière Sauvegarde, marqueur « changé », fermeture du Rappel) : hors Sauvegarde, non versionnées. Une Restauration compte comme un changement.
- **Ne jamais écraser l'illisible** : JSON invalide ou version inconnue au lancement → rien n'est écrit, écran d'erreur qui propose la Restauration (le code actuel repart à vide et écrase). Une Sauvegarde plus récente que l'app est refusée sans rien toucher (« Mettez l'app à jour »).
- **ADR** : 0001 rédigé. Pas de nouveau terme au glossaire : ce sont des détails d'implémentation.

## Comments

- 2026-12-07 (le parent, pendant les Livraisons) : la migration n'est pas silencieuse. L'app détecte la version et propose la mise à jour, en commençant par une Sauvegarde obligatoire. Voir SPEC.md, « Parcours de migration ». Remplace « migration automatique et silencieuse » ci-dessus ; la consigne de faire une Sauvegarde avant le déploiement n'est plus nécessaire, le parcours l'impose.
