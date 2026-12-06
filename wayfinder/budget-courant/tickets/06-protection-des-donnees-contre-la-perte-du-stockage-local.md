---
title: Protection des données contre la perte du stockage local
labels: [wayfinder:grilling]
status: closed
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

Décidé avec le parent le 2026-12-06.

- **Stockage persistant.** On appelle `navigator.storage.persist()` à chaque lancement tant que `persisted()` renvoie faux. Aucune invite. L'état s'affiche en une ligne dans l'écran Sauvegarde, et nulle part ailleurs.
- **Sauvegarde.** Le bouton « Sauvegarder » ouvre la feuille de partage Android (Web Share avec fichier) pour l'envoyer vers Drive, le courriel, etc. Si le partage de fichiers manque ou échoue, le fichier se télécharge (`<a download>`). On écarte File System Access et l'API Drive.
- **Format.** Un seul fichier JSON qui contient toute l'app (Budget courant, Voyage actif, Voyages archivés), avec le numéro de version du format et la date de création. Il se nomme `buddybudget-AAAA-MM-JJ.json`. Ni sauvegarde partielle, ni chiffrement. La version 1 est l'ancien format (un seul Voyage).
- **Restauration.** Elle remplace toutes les données, sans fusion. On affiche d'abord la date du fichier et un résumé (Balance du Budget courant, Voyage actif, nombre de Voyages archivés). La confirmation propose « Sauvegarder d'abord » (facultatif). Un fichier invalide est refusé sans rien toucher. Toute version passée du format est acceptée et passe par la même migration que le premier lancement : la Sauvegarde d'avant la migration (BUD.03) reste restaurable pour toujours.
- **Rappel de sauvegarde.** Un bandeau s'affiche quand les données ont changé depuis la dernière Sauvegarde **et** que celle-ci a plus de 7 jours ou n'a jamais eu lieu. Il se ferme jusqu'au lendemain. Il apparaît aussi tout de suite quand un Voyage se termine. Une Sauvegarde compte dès que le partage ou le téléchargement réussit : on ne peut pas vérifier que Drive a reçu le fichier.
- **Emplacement.** Une icône ⚙ en haut, visible sur les trois onglets, ouvre l'écran Sauvegarde : Sauvegarder, Restaurer, date de la dernière Sauvegarde, état du stockage persistant. Pas de quatrième onglet.
- **Moteur de stockage.** On garde le localStorage, sans passer à IndexedDB : la durabilité est la même (BUD.05).
- **Séquence.** Tout ce mécanisme sort dans la première version, sur l'ancien format, avant la version qui migre (BUD.03).
- **Glossaire.** Ajout de Sauvegarde, Restauration et Rappel de sauvegarde.

## Comments

- 2026-12-06 : le parent évoque une sauvegarde vers Google Drive. Deux voies à comparer :
  1. **Partage manuel** : un fichier JSON partagé vers Drive (Web Share). Aucune configuration, marche déjà sur Chrome Android (BUD.05). Mais le geste est manuel.
  2. **Sauvegarde automatique** par l'API Drive : un projet Google Cloud, un ID client OAuth, Google Identity Services et la portée `drive.file` (ou `drive.appdata`), avec du réseau. Points à vérifier : le jeton d'accès côté navigateur expire vite (environ 1 h), ce qui force sans doute une reconnexion ; la vérification de l'app par Google.
  Si on retient la voie 2, une recherche dédiée (task ou research) doit précéder la décision.
- 2026-12-06 : penchant du parent (pas encore tranché) : partage manuel vers Drive avec un rappel de sauvegarde dans l'app. L'API Drive n'est pas retenue pour l'instant.
- 2026-12-06 (BUD.03) : quel que soit le mécanisme retenu, il sort dans une version distincte, et le parent s'en sert, avant la version qui migre les données.
