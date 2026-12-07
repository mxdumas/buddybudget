---
title: Migration v2 et navigation par onglets
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T14:01:16Z
blocked-by: [BUD.11, BUD.12, BUD.13]
from: BUD.09
---

## What to build

Le premier pas de la version 2 : le format v2, la migration v1 → v2 et la navigation par onglets. Voir [SPEC.md](../../../SPEC.md), « Navigation », « Données et format », « Parcours de migration » et « Migration v1 → v2 ».

La migration n'est jamais silencieuse : l'app détecte la v1 et propose la mise à jour, qui commence par une Sauvegarde obligatoire.

## Acceptance criteria

- [x] `format` ajoute la v2 (Budget courant, Voyage actif, Voyages archivés) et la migration v1 → v2 ; `lire` rend toujours la version courante ; les données vivent dans `buddybudget.data` ; `buddybudget.trip` n'est jamais effacée.
- [x] Migration : Solde de départ 0 ; l'ancien Voyage devient le Voyage actif « Voyage <devise étrangère> », apport = Budget initial, prélèvement = 0, Recharges de source « Extérieur », entrées intactes ; une v1 dont la devise locale n'est pas CAD est refusée comme illisible.
- [x] Parcours de migration : au lancement sur des données v1 (non nulles), écran « Mise à jour des données » à la place des onglets ; Sauvegarde obligatoire (bouton Mettre à jour inactif tant qu'elle n'a pas réussi pendant le parcours) ; rien n'est écrit avant « Mettre à jour » ; l'écran propose aussi Restaurer. Données absentes (`null`) : migration directe, sans parcours.
- [x] Une Sauvegarde v1 restaurée est migrée à la Restauration, que la confirmation annonce ; le fichier tient lieu de Sauvegarde.
- [x] Trois onglets en bas : Budget (par défaut, Balance du Budget courant et Solde de départ), Voyage (l'écran actuel du Voyage, avec son nom modifiable ; état vide sans Voyage actif), Archives (liste vide). Point sur l'onglet Voyage quand un Voyage est actif. ⚙ et Rappel visibles sur les trois onglets.
- [x] Le bouton « Terminer le voyage » qui efface tout est retiré tant que BUD.16 n'est pas livré.
- [x] Tests Vitest : migration du Voyage réel (Balance inchangée, nom « Voyage USD »), de `null`, refus d'une v1 non-CAD.

## Answer

Livré sur la branche `feat/bud-14-migration-v2-et-navigation-par-onglets`.

**Schéma v2** (complet dès maintenant pour BUD.15 à BUD.20, documenté dans `src/format.ts`) :
`{ version: 2, budget: { startBalance, entries }, trip: Voyage | null, archived: VoyageArchive[] }`.
- **Règle des dates** : tout horodatage (`date` d'une entrée, `createdAt`, `archivedAt`) est un instant ISO UTC (`toISOString()`) ; un jour choisi par le parent sera stocké à midi local (`jour.instantDuJour`, testé, pour BUD.15) ; `start` et `end` restent en AAAA-MM-JJ ; comparaisons au jour par `jourLocal(new Date(x))`, tris sur l'instant (`Date.parse`). Documentée dans `format.ts`, l'ADR 0001 et SPEC.md.
- Entrée du Budget courant : `id, kind (purchase|topup), amount (CAD), note, date`, sans devise ni Taux.
- Voyage : `id, name, start, end, foreign, rate, withdrawal (prélèvement), contribution (apport), createdAt, entries`. Budget initial = prélèvement + apport (non stocké). Les entrées gardent les champs de la v1 (`id, kind, amount, currency, rate, note, date`) ; une Recharge porte en plus `source: exterieur | budget`, un Achat n'en a pas. Lecture tolérante (normalisation propre à la v2, juste après la validation) : une Recharge sans `source` est lue comme `exterieur`, la `source` d'un Achat est retirée ; une valeur inconnue sur une Recharge reste refusée.
- Voyage archivé : tout le Voyage, plus `archivedAt`, `outcome: revenue | deficit-reporte | deficit-laisse` et `transferred` (montant signé passé au Budget courant, stocké pour qu'il ne bouge plus jamais).
- **Transferts dérivés, non stockés** (`src/courant.ts`) : prélèvement à `createdAt`, Recharges de source `budget` à leur date (au Taux de la Recharge), retour ou déficit reporté à `archivedAt`. Ils ne peuvent pas se désynchroniser, et ceux d'un Voyage archivé sont figés. Phrase ajoutée à l'ADR 0001.

**Migration v1 → v2** : fonction pure dans la chaîne de `lire`. Nom « Voyage <devise> », apport = Budget initial, prélèvement 0, Recharges `exterieur`, entrées intactes (champs inconnus compris), Taux courant gardé, id fixe `voyage-v1`. Date de création = l'instant le plus ancien entre la première entrée et midi local du départ ; sans effet puisque le prélèvement est nul. Devise locale non CAD : erreur dédiée `devise-locale`, traitée comme illisible (écran d'erreur, Restauration), avec son message au lancement et à la Restauration (« Cette Sauvegarde a une devise locale autre que CAD : l'app ne sait pas la reprendre »). Balance identique au centime (testé sur le Voyage réel type).

**Stockage** : `buddybudget.data` lue si elle existe, sinon `buddybudget.trip` ; celle-ci n'est jamais écrite ni effacée. Verrou à trois états : fermé (lecture ratée : seule la Restauration écrit, après copie sous `<clé lue>.illisible`), parcours (seuls « Mettre à jour » et la Restauration écrivent), ouvert. Toute écriture réécrit toute la valeur, et est refusée si l'état ne se relirait pas par `lire` (un défaut de l'app ne peut pas enfermer le parent derrière l'écran d'erreur). « Mettre à jour » ne note pas de changement (ce sont les données qu'on vient de sauvegarder). Une v1 absente ou `null` donne un état vide sans parcours, et rien n'est écrit avant le premier changement. La copie illisible vise la clé lue : `buddybudget.data.illisible`, ou `buddybudget.trip.illisible` si `buddybudget.data` n'existait pas (SPEC et ADR alignés).

**Plusieurs onglets** (perte reproduite en revue : deux onglets en parcours, le second « Mettre à jour » écrasait un Achat du premier) : concurrence optimiste. `storage` retient le texte de `buddybudget.data` lu ou écrit en dernier ; `enregistrer` et `mettreAJour` refusent (`ConflitEcriture`) si la valeur stockée a changé juste avant l'écriture, donc « Mettre à jour » est refusé dès que `buddybudget.data` existe déjà. L'app relit alors et l'affiche avec l'avis « Les données ont changé dans un autre onglet : rechargées. » au lieu d'écraser. Elle relit aussi sur l'événement `storage` et au retour sur l'onglet (`visibilitychange`) si la valeur a changé. Tout échec d'écriture relit le stockage : la modification refusée n'est pas gardée en mémoire. La Restauration, remplacement voulu et confirmé, n'est pas soumise à ce contrôle.

**Parcours** : écran « Mise à jour des données » à la place des onglets ; Sauvegarde obligatoire (enveloppe dont `data` est la v1 brute) ; « Mettre à jour » inactif tant qu'elle n'a pas réussi pendant le parcours (annulation du partage exclue) ; Restaurer proposé ; rien n'est écrit avant, pas même le Taux (l'app normale ne démarre qu'après).

**Restauration** : un fichier v1 est migré par `lire` ; la confirmation l'annonce. Le résumé donne la Balance du Budget courant, le Voyage actif (nom, dates, Balance, entrées) et le nombre de Voyages archivés.

**UI** : `main.ts` découpé (`ecran-budget.ts`, `ecran-voyage.ts`, `affichage.ts`). Onglets Budget (défaut ; Balance, liste avec Transferts ⇄, Solde de départ en bas, non éditables avant BUD.15), Voyage (écran existant, nom modifiable, étiquette de source ; état vide avec Balance du Budget courant et création minimale nom + dates + devise étrangère + apport), Archives (liste simple, vide). Point sur Voyage, ⚙ et Rappel sur les trois onglets. « Terminer le voyage » retiré. `aDesDonnees` du Rappel : Voyage, archive, entrée ou Solde de départ non nul.

**Vérification** : 223 tests Vitest ; build ; parcours complet joué en Chromium headless sur `vite preview` (Taux simulé) : v1 réaliste → écran de mise à jour → bouton inactif → Sauvegarde téléchargée (v1 brute) → Mettre à jour → Budget à 0 → Voyage « Voyage USD » à la même Balance CAD → `buddybudget.trip` intacte ; annulation du partage ; Restaurer depuis le parcours ; lancement sans données ; v1 non CAD → erreur au message dédié → Restauration avec copie `buddybudget.trip.illisible` ; deux onglets en parcours (avec l'événement `storage`, puis sans, où seul le contrôle avant écriture protège) : l'Achat de A n'est jamais perdu ; écriture périmée refusée et rechargée.
- Revue Codex : toute exception de migration devient un refus `illisible` (une date v1 invalide ne fait plus planter le lancement) ; « Mettre à jour » est refusé si `buddybudget.trip` a changé depuis la Sauvegarde du parcours (onglet resté en v1), qui est alors à refaire ; « Mettre à jour » exige que la Sauvegarde contienne exactement les données lues et encore stockées.

## Comments
