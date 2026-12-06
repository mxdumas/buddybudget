---
title: Protection des données contre la perte du stockage local
labels: [wayfinder:grilling]
status: open
assignee: claude:wayfinder
claimed-at: 2026-12-06T20:42:34Z
blocked-by: [BUD.05]
---

## Question

Comment protège-t-on les données de BuddyBudget contre la perte du stockage local ?

- Demande-t-on le stockage persistant au lancement ?
- Faut-il une sauvegarde manuelle (fichier) et une restauration ? Où se range le bouton, quel format ?
- Faut-il un rappel de sauvegarde (par exemple, aucune sauvegarde depuis N jours) ?
- Doit-on changer de stockage (localStorage vers IndexedDB) ?

## Context

Le parent veut être sûr de ne jamais perdre le budget de l'enfant (2026-12-06). L'Export est rentré dans le périmètre de la Carte, mais seulement pour la sauvegarde et la restauration, sans export CSV pour analyse. La sauvegarde unique du Voyage déjà utilisé avant le déploiement reste dans BUD.03. Attend les faits de BUD.05.

## Answer

## Comments

- 2026-12-06 : le parent évoque une sauvegarde vers Google Drive. Deux voies à comparer :
  1. **Partage manuel** : un fichier JSON partagé vers Drive (Web Share). Aucune configuration, marche déjà sur Chrome Android (BUD.05). Mais le geste est manuel.
  2. **Sauvegarde automatique** par l'API Drive : un projet Google Cloud, un ID client OAuth, Google Identity Services et la portée `drive.file` (ou `drive.appdata`), avec du réseau. Points à vérifier : le jeton d'accès côté navigateur expire vite (environ 1 h), ce qui force sans doute une reconnexion ; la vérification de l'app par Google.
  Si on retient la voie 2, une recherche dédiée (task ou research) doit précéder la décision.
- 2026-12-06 : penchant du parent (pas encore tranché) : partage manuel vers Drive avec un rappel de sauvegarde dans l'app. L'API Drive n'est pas retenue pour l'instant.
- 2026-12-06 (BUD.03) : quel que soit le mécanisme retenu, il sort dans une version distincte, et le parent s'en sert, avant la version qui migre les données.
