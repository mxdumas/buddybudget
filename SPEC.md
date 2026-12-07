# BuddyBudget — Spec

Petite PWA, inspirée de TravelSpend, pour suivre l'argent de mon fils : son Budget courant, au quotidien, et ses Voyages, chacun suivi à part puis archivé. Vocabulaire : voir [GLOSSARY.md](GLOSSARY.md). Format de stockage : voir [ADR 0001](docs/adr/0001-format-de-stockage-cle-versionnee-et-sauvegarde-en-enveloppe.md). Les décisions détaillées sont dans la Carte [Budget courant et archivage des Voyages](wayfinder/budget-courant/map.md).

## Utilisation

- Un seul utilisateur (le parent), sur un téléphone Android. Pas de compte, pas de synchro.
- PWA installable, qui marche hors-ligne. Données stockées sur l'appareil (localStorage), protégées par la Sauvegarde.
- Hébergée sur GitHub Pages (HTTPS, nécessaire pour l'installation).
- Devise locale : CAD, partout. Elle ne se choisit pas.

## Navigation

- Une barre fixe en bas, trois onglets : **Budget** (écran par défaut au lancement), **Voyage** et **Archives**.
- Un point sur l'onglet Voyage signale un Voyage actif.
- Une icône ⚙ en haut, visible sur les trois onglets, ouvre l'écran Sauvegarde.
- Le Rappel de sauvegarde, quand il s'affiche, est un bandeau en haut des trois onglets.

## Budget courant (onglet Budget)

Le Budget courant existe toujours. Il est en CAD seulement.

- **Balance** en CAD, en grand, en rouge si elle est négative. C'est le seul indicateur : ni total du mois, ni Reste/jour.
- Boutons **+ Achat** et **+ Recharge**.
- Une seule liste, du plus récent au plus ancien, qui mêle Achats, Recharges et Transferts. Chaque Transfert porte l'icône ⇄, le nom de son Voyage et son mouvement : Prélèvement, Recharge du voyage, Retour de la Balance ou Déficit reporté.
- Le **Solde de départ** ferme la liste. Il se modifie en le touchant. Il peut valoir zéro ou être négatif. Il vaut 0 au premier lancement.
- Toucher un Achat ou une Recharge l'ouvre pour le modifier ou le supprimer.
- Toucher un Transfert ne le modifie pas : un dialogue explique qu'il suit son Voyage et propose d'ouvrir ce Voyage (onglet Voyage s'il est actif, sa fiche d'archive sinon).

### Achat et Recharge dans le Budget courant

- Montant en CAD, note facultative, date (aujourd'hui par défaut, modifiable). Ni devise ni Taux : un achat fait en USD se saisit au montant prélevé en CAD.
- Rien de récurrent : tout se saisit à la main.

## Voyage actif (onglet Voyage)

Un seul Voyage actif à la fois. Le Budget courant reste pleinement utilisable pendant le Voyage.

### Sans Voyage actif

L'onglet montre un état vide, la Balance du Budget courant et un bouton **Créer un voyage**.

### Créer un Voyage

- **Nom**, obligatoire (ex. « Paris »).
- Dates de départ et de retour.
- **Devise étrangère**, parmi USD et EUR (liste facile à étendre). La devise locale est CAD.
- **Prélèvement sur le Budget courant**, en CAD, avec la Balance disponible affichée. Peut valoir 0.
- **Apport extérieur**, en CAD. Peut valoir 0.
- Le **Budget initial** (prélèvement + apport) s'affiche, calculé en direct.
- Prélever plus que la Balance du Budget courant est permis : un avertissement donne la Balance qui en résultera, sans bloquer.
- Le Taux est récupéré automatiquement si on a du réseau, sinon saisi à la main.
- À la création, un prélèvement non nul crée un Transfert « Prélèvement » dans le Budget courant, daté du jour.

### Écran du Voyage actif

- Le **nom** du Voyage, modifiable tant que le Voyage est actif.
- **Balance** dans les deux devises, l'étrangère en grand. En rouge si elle est négative.
- **Budget/jour prévu** et **Reste/jour**. Le Reste/jour s'affiche en rouge s'il est sous le Budget/jour prévu, sans alerte ni blocage.
- Avant le départ : on affiche le Budget/jour prévu. Après le retour : on affiche le bilan (reste ou dépassement).
- Une ligne **Budget initial : prélèvement + apport**, avec un bouton Modifier. Modifier le prélèvement met son Transfert à jour (le crée s'il passe de 0 à plus, le retire s'il revient à 0).
- La liste des Achats et des Recharges, du plus récent au plus ancien. Chaque Recharge porte une étiquette de source : « extérieur » ou « du Budget courant ». On peut modifier ou supprimer chaque entrée.
- Le Taux courant, avec la date de sa dernière récupération et un bouton pour le forcer à la main.
- Un bouton **Terminer le voyage**.
- Un bouton **Supprimer le voyage**.

### Achat et Recharge dans un Voyage

- Montant, devise (étrangère par défaut pour un Achat, locale pour une Recharge), note facultative, date (aujourd'hui par défaut, modifiable).
- L'entrée garde le Taux courant au moment de la saisie. Elle n'est jamais recalculée ensuite.
- Une Recharge a une **source** : « Extérieur » (par défaut) ou « Budget courant », avec la Balance du Budget courant affichée. Avec le Budget courant, un Transfert « Recharge du voyage » du même montant en CAD (converti avec le Taux de la Recharge) se crée dans le Budget courant, à la date de la Recharge.
- Modifier une Recharge puisée dans le Budget courant (montant, devise, date, source) met son Transfert à jour ; la supprimer, ou passer sa source à « Extérieur », le retire.

### Terminer un Voyage

Un dialogue montre la Balance du Voyage en CAD, calculée avec le Taux propre à chaque entrée (jamais reconvertie au Taux du jour).

- **Balance positive ou nulle** : elle revient au Budget courant par un Transfert « Retour de la Balance ». Le dialogue montre la Balance du Budget courant avant → après.
- **Balance négative** : le parent doit choisir entre **reporter le déficit** sur le Budget courant (Transfert « Déficit reporté », négatif) et **le laisser au Voyage archivé** (le Budget courant ne bouge pas).
- Le Transfert est daté du jour de la fin.
- Le Voyage devient un Voyage archivé, avec sa date d'archivage et le sort de sa Balance (revenue, déficit reporté, déficit laissé).
- On revient à l'onglet Budget, et le Rappel de sauvegarde s'affiche tout de suite.
- On peut terminer un Voyage à tout moment, même avant la date de retour.

### Supprimer un Voyage actif

- Pour un Voyage créé par erreur ou utilisé pour un essai, même s'il a des entrées.
- La confirmation donne le nombre d'entrées et propose de faire une Sauvegarde d'abord.
- Le Voyage disparaît, avec tous ses Transferts (prélèvement, Recharges du voyage) : la Balance du Budget courant revient à ce qu'elle serait sans ce Voyage. Il ne va pas dans les Archives.

## Voyages archivés (onglet Archives)

- La liste des Voyages archivés, du plus récent au plus ancien : nom, dates, Balance finale, nombre d'entrées.
- Un Voyage archivé s'ouvre en **lecture seule** :
  - un bandeau « archivé le … · lecture seule » ;
  - un bilan : Budget initial, Recharges, Achats, Balance finale ;
  - le sort de la Balance : revenue au Budget courant, déficit reporté ou déficit laissé ;
  - ses entrées, qu'on ne peut pas toucher.
- Retour par « ‹ Voyages archivés ».
- Un Voyage archivé est **définitif** : il ne se supprime pas, ne se corrige pas et ne se rouvre pas. Ses Transferts ne changent plus. Une erreur découverte après la fin se règle par un Achat ou une Recharge dans le Budget courant.

## Sauvegarde (écran ⚙)

- **Sauvegarder** : produit un fichier JSON qui contient toute l'app (Budget courant, Voyage actif, Voyages archivés), nommé `buddybudget-AAAA-MM-JJ.txt` (type `text/plain`) : Chrome Android ne partage pas de fichier .json, alors l'extension est .txt, mais le contenu reste le JSON de l'enveloppe. La Restauration reconnaît une Sauvegarde par son contenu, jamais par son extension, et accepte un .txt comme un .json. Le bouton ouvre la feuille de partage Android (Web Share avec fichier), pour l'envoyer vers Drive, le courriel, etc. Si le partage de fichiers manque ou échoue, le fichier se télécharge. La Sauvegarde compte dès que le partage ou le téléchargement réussit.
- **Restaurer** : on choisit un fichier. L'app affiche d'abord la date du fichier et un résumé (Balance du Budget courant, Voyage actif, nombre de Voyages archivés). La confirmation propose « Sauvegarder d'abord » (facultatif). La Restauration remplace toutes les données, sans jamais fusionner.
  - Un fichier invalide ou étranger est refusé sans rien toucher.
  - Un fichier fait par une version plus récente de l'app est refusé sans rien toucher : « Mettez l'app à jour ».
  - Un fichier fait par n'importe quelle version plus ancienne est accepté. La confirmation annonce qu'il sera mis à jour au format courant ; le fichier lui-même tient lieu de Sauvegarde, et la migration se fait à la Restauration, sans repasser par le parcours de migration.
- La **date de la dernière Sauvegarde**.
- L'**état du stockage persistant**, en une ligne (accordé ou non). Il ne s'affiche nulle part ailleurs.
- Ni sauvegarde partielle, ni chiffrement, ni sauvegarde automatique.

### Rappel de sauvegarde

- Un bandeau qui s'affiche quand les données ont changé depuis la dernière Sauvegarde **et** que celle-ci a plus de 7 jours ou n'a jamais eu lieu.
- Il apparaît aussi tout de suite quand un Voyage se termine.
- Il se ferme jusqu'au lendemain.
- Une Restauration compte comme un changement.

### Stockage persistant

À chaque lancement, tant que `navigator.storage.persisted()` renvoie faux, l'app appelle `navigator.storage.persist()`. Aucune invite.

## Données et format

Le détail et les options écartées sont dans l'[ADR 0001](docs/adr/0001-format-de-stockage-cle-versionnee-et-sauvegarde-en-enveloppe.md).

- Tout l'état tient dans une seule clé, `buddybudget.data`, réécrite en entier à chaque changement. Elle porte un champ entier `version`. Le format de cette spec est la **version 2**.
- La **version 1** est l'ancien format : un seul Voyage, sous la clé `buddybudget.trip`, sans champ `version`.
- Un seul point d'entrée lit toute donnée inconnue (au lancement comme à la Restauration) et détecte sa version. La chaîne de migrations vN → vN+1 la mène jusqu'à la version courante. Aucune étape n'est jamais retirée.
- Au lancement, une donnée d'une version plus ancienne n'est **jamais migrée en silence** : l'app ouvre le parcours de migration (ci-dessous).
- `buddybudget.trip` n'est jamais effacée. Avant toute migration future qui réécrit `buddybudget.data`, l'ancienne valeur est copiée sous `buddybudget.data.v<N>` ; seule la plus récente est gardée.
- La Sauvegarde est une enveloppe fixe `{ app: "buddybudget", savedAt: <ISO>, data: <état stocké tel quel> }`. Pour la v1, `data` est l'ancien Voyage, ou `null`.
- **Dates** : tout horodatage (date d'une entrée, création, archivage) est stocké comme un instant ISO UTC ; un jour choisi par le parent est stocké à midi local de ce jour ; seuls le départ et le retour d'un Voyage restent des jours AAAA-MM-JJ. Les comparaisons au jour se font en date locale, les tris sur l'instant.
- Plusieurs onglets peuvent ouvrir l'app : avant chaque écriture, l'app vérifie que les données stockées n'ont pas changé depuis sa dernière lecture ; sinon elle les relit (« rechargées ») au lieu de les écraser.
- Les données propres à l'appareil (date de la dernière Sauvegarde, marqueur « changé depuis », fermeture du Rappel) vivent dans `buddybudget.device`, hors Sauvegarde et sans version.
- **Ne jamais écrire par-dessus ce qu'on ne sait pas lire** : si les données sont illisibles ou d'une version inconnue au lancement, l'app n'écrit rien, affiche une erreur et propose la Restauration.
- Une Restauration depuis cet écran d'erreur copie d'abord la valeur illisible telle quelle sous `<clé lue>.illisible` (`buddybudget.data.illisible`, ou `buddybudget.trip.illisible` si `buddybudget.data` n'existait pas) ; seule la plus récente est gardée.

### Parcours de migration

Quand l'app détecte au lancement des données d'une version plus ancienne que la sienne, elle ne les touche pas et ouvre un écran « Mise à jour des données », à la place des onglets :

1. L'écran annonce la mise à jour (ancienne version → nouvelle) et ce qu'elle change, en une ou deux phrases.
2. **Sauvegarder d'abord**, obligatoire : le même geste que dans l'écran ⚙ (partage, ou téléchargement à défaut). Le bouton suivant reste inactif tant qu'une Sauvegarde des données actuelles n'a pas réussi pendant ce parcours.
3. **Mettre à jour** : la migration s'exécute, l'ancienne valeur reste en place (`buddybudget.trip` pour la v1, `buddybudget.data.v<N>` ensuite), puis l'app s'ouvre sur l'onglet Budget.

Tant que le parent n'a pas mis à jour, rien n'est écrit : l'app reste sur cet écran, qui propose aussi Restaurer. Le même parcours sert à toute migration future.

### Migration v1 → v2

- Le Budget courant est créé avec un Solde de départ à 0 et aucune entrée.
- L'ancien Voyage, s'il existe, devient le **Voyage actif**, avec toutes ses entrées telles quelles, même celles qui n'ont rien à voir avec le voyage. Son nom est « Voyage » suivi de sa devise étrangère (« Voyage USD ») ; apport = son Budget initial, prélèvement = 0 ; ses Recharges ont la source « Extérieur ».
- Le parent le renomme s'il le veut, puis le termine par le flux normal : sa Balance revient au Budget courant par un Transfert.
- Sans ancien Voyage (`null`), la migration se fait sans parcours : il n'y a rien à sauvegarder.
- Un ancien Voyage dont la devise locale n'est pas CAD est traité comme illisible : rien n'est écrit, l'app le dit et propose la Restauration. Une Sauvegarde dans ce cas est refusée avec le même motif.

## Taux de change

- Source : l'API Frankfurter (taux BCE, gratuite, sans clé).
- On essaie de récupérer le Taux du Voyage actif au démarrage de l'app, s'il y a du réseau. En cas d'échec, on garde le dernier Taux connu.
- Un Taux forcé à la main remplace le courant jusqu'à la prochaine récupération réussie.
- Le Budget courant n'a pas de Taux.

## Calculs

- Montant d'une entrée de Voyage en CAD : converti avec le Taux de l'entrée.
- Une Recharge puisée dans le Budget courant compte, dans le Voyage comme dans son Transfert, pour son montant en CAD arrondi au centime : le Voyage reçoit exactement ce qui a quitté le Budget courant, et l'argent qui fait l'aller-retour se conserve au centime près. Les Recharges extérieures et les Achats ne sont pas arrondis.
- Balance du Budget courant = Solde de départ + Σ Recharges − Σ Achats + Σ Transferts, où un Prélèvement et une Recharge du voyage sont négatifs, un Retour de la Balance positif et un Déficit reporté négatif.
- Balance d'un Voyage (CAD) = Budget initial + Σ Recharges − Σ Achats. Sa Balance étrangère = Balance CAD × Taux courant.
- Nombre de jours = (retour − départ) + 1.
- Budget/jour prévu = (Budget initial + Σ Recharges) ÷ nombre de jours.
- Reste/jour = Balance ÷ jours restants (aujourd'hui inclus ; avant le départ, on compte tous les jours).
- Toute Balance peut devenir négative.
- À la fin d'un Voyage, sa Balance est arrondie au centime, comme à l'affichage, avant de revenir au Budget courant : le Transfert vaut exactement le montant montré. Une Balance qui s'affiche 0,00 $ revient sans question de déficit.

## Ordre de sortie

1. **Version Sauvegarde**, sur l'ancien format v1 : écran ⚙ (Sauvegarder, Restaurer, date de la dernière Sauvegarde, stockage persistant), Rappel de sauvegarde, `persist()`, Sauvegarde déjà dans l'enveloppe, et lecture qui n'écrase jamais l'illisible.
2. **Version 2**, qui migre les données par le parcours de migration (Sauvegarde obligatoire d'abord) et apporte le Budget courant, les onglets, la création à deux sources, les Transferts, la fin et la suppression d'un Voyage, et les Archives.

D'ici la version 2, consigne au parent : ne pas appuyer sur « Terminer le voyage » dans la version installée, qui efface tout.

## Hors périmètre

Catégories, entrées récurrentes, budget mensuel, export pour analyse (CSV, tableur), synchro entre appareils, plusieurs utilisateurs, frais bancaires, sauvegarde automatique (API Drive), conversion entre le Budget courant et une autre devise que CAD.
