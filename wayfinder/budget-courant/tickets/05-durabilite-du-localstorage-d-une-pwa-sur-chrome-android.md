---
title: Durabilité du localStorage d'une PWA sur Chrome Android
labels: [wayfinder:research]
status: closed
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

- **Ce qui efface le stockage.** Le localStorage, IndexedDB, Cache et les service workers partagent le même bucket d'origine, effacé d'un bloc (WHATWG Storage §4.1 et §7). En mode best-effort, Chrome évince toute l'origine la moins récemment utilisée quand le disque manque d'espace (MDN, web.dev). L'utilisateur peut tout effacer, quel que soit le mode : paramètres du site, données de navigation, stockage de l'app Chrome. Pour la désinstallation sur Android, rien n'est documenté (« Deleting the icon may not clear the storage », web.dev), donc rien n'est garanti dans un sens ni dans l'autre. Aucune source ne dit qu'une mise à jour du service worker touche au localStorage ; le vrai risque à la mise à jour est du code qui lirait mal l'ancien format (inférence).
- **`persist()`.** Il protège tout le bucket, localStorage compris (web.dev le nomme explicitement). Chrome l'accorde ou le refuse **sans invite**, par heuristiques : engagement, site installé ou en favori, notifications. Une PWA installée a donc de bonnes chances de l'obtenir, mais ce n'est pas garanti : il faut lire le résultat et `persisted()`. Il garantit seulement l'absence d'éviction automatique. Il ne protège ni contre l'effacement par l'utilisateur, ni contre la perte ou la réinitialisation du téléphone, ni contre un bogue de l'app.
- **Sauvegarde hors du navigateur.** Toutes les options existent sur Chrome Android : téléchargement d'un JSON (`<a download>`) ; Web Share avec fichiers (Chrome Android ≥ 76) vers Drive ou le courriel ; File System Access (`showSaveFilePicker` et `showOpenFilePicker`) depuis Chrome 132, avec des bogues signalés sur Android lors de la sortie. Le réimport passe par `<input type="file">` ou `showOpenFilePicker`, avec validation du JSON.
- **localStorage ou IndexedDB.** web.dev recommande IndexedDB (le localStorage est synchrone, plafonné à environ 5 Mio et inaccessible aux workers). Mais la durabilité est **identique** : même bucket, même éviction. Pour un petit historique JSON, le localStorage reste viable. Une migration se justifierait par la taille ou par l'accès aux données, pas par la protection contre la perte.
- **Pour BUD.06 (non tranché).** `persist()` couvre seulement l'éviction. Tous les autres scénarios de perte ne se couvrent que par une copie hors du navigateur, avec un réimport. Le choix du moteur de stockage est orthogonal. Restent à décider : demander `persist()` et afficher son état ? Quel moyen d'export ? Rappel ou export automatique ? Format versionné ?

Contexte : branche `research/durabilite-stockage-pwa`, fichier `docs/research/durabilite-stockage-pwa.md`, <https://github.com/mxdumas/buddybudget/blob/research/durabilite-stockage-pwa/docs/research/durabilite-stockage-pwa.md>. Le fichier distingue les faits sourcés des inférences.

## Comments
