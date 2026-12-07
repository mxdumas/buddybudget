# 0001 – Format de stockage : une clé versionnée, migrations enchaînées, Sauvegarde en enveloppe

Décidé le 2026-12-07 (BUD.08).

## Contexte

L'app range ses données dans le localStorage d'un seul téléphone, et ces données sont réelles : un Voyage y vit déjà, sous la clé `buddybudget.trip`, au format d'origine (un seul Voyage, sans numéro de version). Le nouveau modèle (Budget courant, Voyage actif, Voyages archivés) change ce format. La Sauvegarde sort avant le changement de format et doit rester restaurable pour toujours (BUD.03, BUD.06).

## Décision

- **Une seule clé, `buddybudget.data`**, qui contient tout l'état et qu'on réécrit en entier à chaque changement. Une action qui touche le Budget courant et un Voyage (un Transfert, par exemple) s'écrit donc d'un coup ou pas du tout.
- **Les Transferts ne sont pas stockés** (précisé avec BUD.14) : ils se dérivent du Voyage actif et des Voyages archivés (prélèvement à la date de création, Recharges puisées dans le Budget courant à leur date, retour ou déficit reporté à la date d'archivage, d'après le montant transféré gardé dans le Voyage archivé). Ils ne peuvent donc pas se désynchroniser de leur Voyage, et ceux d'un Voyage archivé ne bougent plus. Le schéma v2 complet est documenté dans `src/format.ts`.
- **Une règle de dates unique** (précisée avec BUD.14) : tout horodatage est un instant ISO UTC (`toISOString()`), un jour choisi par le parent est stocké à midi local de ce jour, seuls le départ et le retour d'un Voyage sont des jours AAAA-MM-JJ ; on compare au jour en date locale et on trie sur l'instant, jamais sur la chaîne.
- **Concurrence optimiste entre onglets** (BUD.14) : l'app retient le texte de `buddybudget.data` lu ou écrit en dernier et refuse d'écrire s'il a changé entre-temps ; elle relit alors au lieu d'écraser. La Restauration, remplacement voulu, n'est pas soumise à ce contrôle.
- **La version est dans la valeur** : un champ entier `version`. L'ancien format (`buddybudget.trip`, sans champ `version`) est la version 1 ; le nouveau commence à 2.
- **Les migrations forment une chaîne** de fonctions pures vN → vN+1. Un seul point d'entrée, `lire(json inconnu) → état courant`, sert au lancement comme à la Restauration. Aucune étape ancienne n'est jamais retirée.
- **La migration au lancement passe par un parcours** (précisé le 2026-12-07 par le parent) : l'app détecte la version, ne migre jamais en silence et propose la mise à jour, qui commence par une Sauvegarde obligatoire. Une Restauration d'un fichier ancien migre directement : le fichier tient lieu de Sauvegarde.
- **On ne perd jamais l'état précédent.** `buddybudget.trip` n'est jamais effacée. Avant toute migration future qui réécrit `buddybudget.data`, l'ancienne valeur est copiée sous `buddybudget.data.v<N>`. Une seule copie est gardée : la plus récente.
- **La Sauvegarde est une enveloppe fixe** `{ app: "buddybudget", savedAt: <ISO>, data: <état stocké tel quel> }`. La version se lit dans `data`, comme au lancement ; pour la v1, `data` est l'ancien Voyage, ou `null`. `app` sert à refuser un fichier étranger. L'enveloppe ne change pas quand le format des données change.
- **Les données propres à l'appareil vivent à part**, dans `buddybudget.device` : date de la dernière Sauvegarde, marqueur « changé depuis », fermeture du Rappel de sauvegarde. Cette clé n'entre pas dans la Sauvegarde et n'est pas versionnée. Une Restauration compte comme un changement.
- **Ne jamais écrire par-dessus ce qu'on ne sait pas lire.** Si les données sont illisibles ou d'une version inconnue, l'app n'écrit rien : elle affiche une erreur et propose la Restauration. Une Sauvegarde d'une version plus récente que l'app est refusée sans rien toucher (« Mettez l'app à jour »). Une Restauration depuis l'écran d'erreur copie d'abord la valeur illisible telle quelle sous `<clé lue>.illisible` (`buddybudget.data.illisible`, ou `buddybudget.trip.illisible` si `buddybudget.data` n'existait pas ; seule la plus récente est gardée), avant de la remplacer. La valeur est toujours restaurée dans `buddybudget.data`.

## Options écartées

- **Plusieurs clés** (une par partie, ou une par Voyage archivé) : on gagnait des écritures plus petites, sans utilité à ce volume, et on perdait l'atomicité.
- **La version dans le nom de la clé** (`buddybudget.v2`, `.v3`…) : chaque migration laisserait une clé de plus, et il faudrait sonder une liste de noms pour retrouver les données.
- **Une Sauvegarde égale à l'état brut** : sans marqueur d'app ni date, impossible de refuser un JSON étranger ou d'afficher la date dans l'aperçu de la Restauration.
- **Repartir à vide sur des données illisibles** (le comportement du code actuel) : la première écriture effaçait l'original.
