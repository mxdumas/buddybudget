---
title: Sauvegarder toutes les données
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T13:18:26Z
blocked-by: [BUD.10]
from: BUD.09
---

## What to build

Écran Sauvegarde ouvert par une icône ⚙ en haut de l'écran, avec le bouton Sauvegarder, la date de la dernière Sauvegarde et l'état du stockage persistant. Voir [SPEC.md](../../../SPEC.md), « Sauvegarde (écran ⚙) » et « Stockage persistant », et l'[ADR 0001](../../../docs/adr/0001-format-de-stockage-cle-versionnee-et-sauvegarde-en-enveloppe.md) pour l'enveloppe et `buddybudget.device`.

Sort sur le format v1, dans la version Sauvegarde.

## Acceptance criteria

- [x] Un module pur `sauvegarde` construit l'enveloppe `{ app: "buddybudget", savedAt, data }`, `data` étant l'état stocké tel quel (l'ancien Voyage ou `null`).
- [x] Sauvegarder ouvre la feuille de partage Android avec le fichier `buddybudget-AAAA-MM-JJ.txt` (`text/plain`, contenu JSON ; Chrome Android ne partage pas de .json) ; sans partage de fichiers, ou s'il échoue, le fichier se télécharge.
- [x] Une Sauvegarde réussie (partage ou téléchargement) enregistre sa date dans `buddybudget.device`, hors des données ; l'écran ⚙ l'affiche.
- [x] À chaque lancement, `navigator.storage.persist()` est appelé tant que `persisted()` est faux, sans invite ; l'écran ⚙ affiche l'état en une ligne.
- [x] Tests Vitest : l'enveloppe relue par `lire` redonne les mêmes données (Voyage et `null`).

## Answer

Fait sur le format v1 : icône ⚙ en haut de l'écran de démarrage et de l'écran du Voyage, écran Sauvegarde (Sauvegarder, date de la dernière Sauvegarde, état du stockage persistant), `persist()` à chaque lancement.

- `src/sauvegarde.ts` (pur) : `envelopper`, `serialiser`, `nomDeFichier` (date locale), `fichierDeSauvegarde`, et déjà `lireSauvegarde` (refuse un fichier étranger, puis passe `data` à `lire`), prête pour la Restauration (BUD.12).
- `data` est relue brute dans `buddybudget.trip` (`donneesStockees` dans `storage.ts`, refusée tant que le verrou de lecture n'est pas levé), donc vraiment « telle quelle ».
- Le fichier est `buddybudget-AAAA-MM-JJ.txt`, en `text/plain`, au partage comme au téléchargement : Chrome Android refuse de partager un .json (`share()` rejeté en NotAllowedError, alors que `canShare` ne vérifie pas le type). Le contenu reste le JSON de l'enveloppe ; SPEC.md est mise à jour, et la Restauration reconnaîtra une Sauvegarde par son contenu, pas par son extension.
- `src/sauvegarder.ts` : la règle « partagée ou téléchargée ⇒ date notée ; annulée ⇒ rien », testée sur les trois issues.
- `src/partage.ts` : `canShare({files})` puis `share` ; AbortError = annulé (rien ne compte, pas de téléchargement) ; tout autre échec ou absence → téléchargement `<a download>` + Blob.
- `src/appareil.ts` : `buddybudget.device`, objet JSON sans version, fusionné à chaque écriture (champs inconnus gardés), illisible = vide ; une date de Sauvegarde non analysable compte comme absente. BUD.13 y ajoutera « changé depuis » et la fermeture du Rappel.
- `src/persistance.ts` : `persist()` seulement si `persisted()` est faux, même sur l'écran d'erreur ; API absente tolérée (« inconnu sur ce navigateur »). L'écran ⚙ attend la demande du lancement avant d'afficher l'état.
- L'écran d'erreur de lecture n'a pas de ⚙.

## Comments
