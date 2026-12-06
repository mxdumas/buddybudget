# Durabilité du localStorage d'une PWA sur Chrome Android

Recherche pour le Ticket BUD.05. Elle prépare la décision BUD.06 (protection des données contre la perte du stockage local) sans la prendre.

Contexte : PWA hors ligne (Vite, TypeScript) servie par GitHub Pages, installée dans Chrome sur un seul téléphone Android. Les données vivent dans le localStorage, clé `buddybudget.trip` (`src/storage.ts`).

Convention : **[Fait]** signale un énoncé documenté, avec sa source. **[Inférence]** signale une déduction de l'auteur qu'aucune source ne dit en toutes lettres.

## 1. Ce qui efface le stockage

### Le modèle : un « bucket » par origine, effacé d'un bloc

- **[Fait]** Le standard Storage range `localStorage`, `indexedDB`, `caches` et `serviceWorkerRegistrations` parmi les endpoints de stockage « local ». Ils partagent le bucket de l'origine. `sessionStorage` est à part. Source : WHATWG Storage §4.1, <https://storage.spec.whatwg.org/#registered-storage-endpoints>.
- **[Fait]** Un bucket local a un mode, `"best-effort"` ou `"persistent"`. Il démarre en best-effort. Source : WHATWG Storage §4.5.
- **[Fait]** « Whenever a storage bucket is cleared by the user agent, it must be cleared in its entirety. » Source : WHATWG Storage §7. MDN décrit la même chose : « When an origin's data is evicted by the browser, all of its data, not parts of it, is deleted at the same time. » Source : <https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria>.
- **[Inférence]** Le localStorage et IndexedDB tombent donc ensemble. Passer à IndexedDB ne protège pas mieux contre l'éviction.

### Événement par événement

| Événement | Effet sur le localStorage | Statut |
|---|---|---|
| Manque d'espace disque (éviction) | Chromium évince toutes les données de l'origine la moins récemment utilisée (LRU), puis passe à la suivante. Les origines persistantes sont sautées. | [Fait] MDN (page ci-dessus) ; web.dev : « Chromium-based browsers will begin to evict data when the browser runs out of space… clearing all site data from the least recently used origin first », <https://web.dev/articles/storage-for-the-web> |
| Quota de l'origine dépassé | Une écriture qui dépasse le quota échoue (`QuotaExceededError`). Le Web Storage est plafonné à environ 5 Mio par origine. Rien n'est effacé. | [Fait] MDN (page ci-dessus) |
| L'utilisateur vide les données (paramètres du site, « Effacer les données de navigation », « Vider le stockage » de l'app Chrome dans Android) | Tout est effacé, **même en mode persistent**. | [Fait] Persistent : « only evicted, or deleted, if the user chooses to, by using their browser's settings » (MDN) ; « The user agent cannot clear storage marked as persistent without involvement from the origin or user » (WHATWG §5). Le cas « Vider le stockage » d'Android est une [Inférence] : l'action efface tout le profil Chrome. |
| Désinstallation de la PWA | Non documenté pour Android. web.dev dit seulement : « Deleting the icon may not clear the storage that a PWA is using. » Sur Android, les installations pointent vers la même instance et le même stockage que le navigateur. | [Fait] partiel, <https://web.dev/learn/pwa/installation>. [Inférence] On ne peut pas compter sur une désinstallation qui garde les données, ni sur une qui les efface : le comportement n'est pas garanti. |
| Mise à jour du service worker | Aucun effet documenté sur le localStorage. Le service worker et le localStorage sont deux endpoints distincts, et une mise à jour du service worker ne vide que les caches que le code de l'app supprime lui-même. | [Inférence] tirée du modèle des endpoints (WHATWG §4.1). Aucune source ne dit qu'une mise à jour vide le localStorage. Le risque réel est ailleurs : un nouveau code qui lit mal l'ancien format JSON. |
| Navigation privée | Les données disparaissent à la fin de la session. | [Fait] MDN. Hors sujet pour une PWA installée. |
| Éviction proactive (sans manque d'espace) | Seul Safari la pratique. | [Fait] MDN. Ne concerne pas Chrome. |

## 2. `navigator.storage.persist()`

- **Ce qu'il protège : tout le bucket, localStorage compris.** [Fait] web.dev : une fois la persistance accordée, le navigateur n'évince pas « Cache API, Cookies, DOM Storage (Local Storage), File System API, IndexedDB, and service workers ». Source : <https://web.dev/articles/persistent-storage>. C'est cohérent avec WHATWG §4.1, qui met le localStorage dans le bucket local. MDN ne nomme qu'IndexedDB et Cache dans ce passage, mais n'exclut pas le localStorage.
- **Comment Chrome l'accorde : sans invite.** [Fait] « Safari and most Chromium-based browsers… automatically approve or deny the request based on the user's history of interaction with the site and do not show any prompts to the user » (MDN). Les heuristiques de Chrome citées par web.dev : l'engagement envers le site, le fait que le site soit **installé** ou en favori, et la permission de notifications. Source : <https://web.dev/articles/persistent-storage>.
- **[Inférence]** Une PWA installée a de bonnes chances d'obtenir la persistance, mais aucune source ne le garantit. Il faut lire le booléen renvoyé par `persist()` et vérifier `navigator.storage.persisted()`. `persist()`, `persisted()` et `estimate()` existent sur Chrome Android, d'après les données de compatibilité MDN : <https://github.com/mdn/browser-compat-data/blob/main/api/StorageManager.json>.
- **Ce qu'il garantit** : pas d'éviction automatique sous pression d'espace (WHATWG §5 et §7.1 ; MDN).
- **Ce qu'il ne garantit pas** :
  - un effacement par l'utilisateur, volontaire ou par erreur (MDN, web.dev) ;
  - la perte ou la casse du téléphone, une réinitialisation d'usine, un changement d'appareil [Inférence évidente : les données ne quittent jamais l'appareil] ;
  - un quota plus grand : chez Chromium, il est le même dans les deux modes (MDN) ;
  - une permission figée : si elle est révoquée, le bucket redevient best-effort (WHATWG §5).

## 3. Sauvegarder et restaurer hors du navigateur

| Moyen | Disponible sur Chrome Android ? | Remarques |
|---|---|---|
| Téléchargement d'un fichier JSON (`Blob` + `<a download>`) | Oui. Fonctionne partout. | [Inférence] Le fichier atterrit dans Téléchargements et survit à un effacement des données de Chrome. C'est à l'utilisateur de le copier ailleurs (Drive, ordinateur). |
| Web Share API avec un fichier (`navigator.share({ files })`) | Oui : `share` depuis Chrome Android 61, le paramètre `files` depuis 76 ; `canShare` depuis 75, `files` depuis 76. | [Fait] MDN browser-compat-data, <https://github.com/mdn/browser-compat-data/blob/main/api/Navigator.json>. Tester d'abord avec `canShare({ files })`. [Inférence] Ouvre la feuille de partage d'Android (Drive, courriel, messagerie), ce qui envoie la sauvegarde hors du téléphone. Elle doit partir d'un geste de l'utilisateur. |
| File System Access API (`showSaveFilePicker`, `showOpenFilePicker`) | Oui depuis Chrome 132 (janvier 2025) : « From Chrome 132, the API is now available on Android and in WebViews. » | [Fait] <https://developer.chrome.com/blog/new-in-chrome-132> ; MDN BCD (`chrome_android` 132), <https://github.com/mdn/browser-compat-data/blob/main/api/Window.json>. Prudence : le fil « Intent to Ship » de blink-dev signalait des bogues sur Android à l'époque (« Enregistrer sous » ne créait pas de nouveau fichier, filtres MIME ignorés), <https://groups.google.com/a/chromium.org/g/blink-dev/c/x3IcFv2jY6c>. Leur correction n'a pas été vérifiée ici. API non Baseline. |
| Réimport | `<input type="file" accept="application/json">` (universel), ou `showOpenFilePicker` sur Chrome ≥ 132. On lit le fichier avec `file.text()`, puis on valide le JSON avant d'écraser la clé `buddybudget.trip`. | [Inférence] Pratique standard. Le sélecteur de fichiers d'Android voit Téléchargements et Drive. |

## 4. localStorage ou IndexedDB ?

- **[Fait]** web.dev déconseille le localStorage : il est synchrone, bloque le thread principal et reste inaccessible depuis les workers et le service worker. Pour les données, l'article recommande IndexedDB. Source : <https://web.dev/articles/storage-for-the-web>.
- **[Fait]** Plafond d'environ 5 Mio par origine pour le localStorage, contre une part du disque pour IndexedDB (jusqu'à 60 % du disque pour une origine sous Chromium). Source : MDN.
- **[Fait]** Sur la durabilité, les deux sont égaux : même bucket, même mode, effacés ensemble (WHATWG §4.1 et §7).
- **[Inférence]** Pour un seul objet JSON de petite taille (un historique de dépenses d'un enfant fait des dizaines de Kio, pas des Mio), la latence et le quota du localStorage ne posent pas de problème réel à court terme. Passer à IndexedDB **ne réduit pas le risque de perte**. Seuls deux moyens le réduisent : `persist()`, contre l'éviction, et une copie hors du navigateur, contre tout le reste. Une migration se justifierait plutôt par la croissance des données, par un besoin d'accès depuis le service worker, ou par des écritures atomiques dans une transaction.

## Ce que cela implique pour BUD.06 (sans trancher)

- Le seul risque que `persist()` couvre est l'éviction sous pression d'espace. Il est réel mais rare, car il faut un téléphone plein et une origine peu utilisée.
- Les autres risques (effacement par l'utilisateur, téléphone perdu ou réinitialisé, bogue de migration du format) ne se couvrent que par une **copie hors du navigateur** : un fichier téléchargé, un partage ou un fichier choisi par l'utilisateur, avec un réimport.
- Le choix entre localStorage et IndexedDB est orthogonal à la protection contre la perte.
- Questions laissées à BUD.06 : appeler `persist()` et afficher son état ? Quel moyen d'export (téléchargement, partage, File System Access avec repli) ? Rappel ou export automatique, et à quelle fréquence ? Le format du fichier doit-il être versionné pour survivre aux évolutions du modèle ?

## Sources

- WHATWG Storage Standard : <https://storage.spec.whatwg.org/>
- MDN, Storage quotas and eviction criteria : <https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria>
- web.dev, Persistent storage : <https://web.dev/articles/persistent-storage>
- web.dev, Storage for the web : <https://web.dev/articles/storage-for-the-web>
- web.dev, Learn PWA, Installation : <https://web.dev/learn/pwa/installation>
- Chrome for Developers, New in Chrome 132 : <https://developer.chrome.com/blog/new-in-chrome-132>
- blink-dev, Intent to Ship: File System Access on Android and WebView : <https://groups.google.com/a/chromium.org/g/blink-dev/c/x3IcFv2jY6c>
- MDN browser-compat-data (Window.json, Navigator.json, StorageManager.json) : <https://github.com/mdn/browser-compat-data>
