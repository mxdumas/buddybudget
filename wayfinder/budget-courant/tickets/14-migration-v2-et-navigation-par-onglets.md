---
title: Migration v2 et navigation par onglets
labels: [enhancement]
status: open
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
- Entrée du Budget courant : `id, kind (purchase|topup), amount (CAD), note, date`, sans devise ni Taux.
- Voyage : `id, name, start, end, foreign, rate, withdrawal (prélèvement), contribution (apport), createdAt, entries`. Budget initial = prélèvement + apport (non stocké). Les entrées gardent les champs de la v1 (`id, kind, amount, currency, rate, note, date`) ; une Recharge porte en plus `source: exterieur | budget`, un Achat n'en a pas.
- Voyage archivé : tout le Voyage, plus `archivedAt`, `outcome: revenue | deficit-reporte | deficit-laisse` et `transferred` (montant signé passé au Budget courant, stocké pour qu'il ne bouge plus jamais).
- **Transferts dérivés, non stockés** (`src/courant.ts`) : prélèvement à `createdAt`, Recharges de source `budget` à leur date (au Taux de la Recharge), retour ou déficit reporté à `archivedAt`. Ils ne peuvent pas se désynchroniser, et ceux d'un Voyage archivé sont figés. Phrase ajoutée à l'ADR 0001.

**Migration v1 → v2** : fonction pure dans la chaîne de `lire`. Nom « Voyage <devise> », apport = Budget initial, prélèvement 0, Recharges `exterieur`, entrées intactes (champs inconnus compris), Taux courant gardé, id fixe `voyage-v1`. Date de création = la plus ancienne date connue (départ ou entrée) ; sans effet puisque le prélèvement est nul. Devise locale non CAD : illisible. Balance identique au centime (testé sur le Voyage réel type).

**Stockage** : `buddybudget.data` lue si elle existe, sinon `buddybudget.trip` ; celle-ci n'est jamais écrite ni effacée. Verrou à trois états : fermé (lecture ratée : seule la Restauration écrit, après copie sous `<clé lue>.illisible`), parcours (seuls « Mettre à jour » et la Restauration écrivent), ouvert. Toute écriture réécrit toute la valeur, et est refusée si l'état ne se relirait pas par `lire` (un défaut de l'app ne peut pas enfermer le parent derrière l'écran d'erreur). « Mettre à jour » ne note pas de changement (ce sont les données qu'on vient de sauvegarder). Une v1 absente ou `null` donne un état vide sans parcours, et rien n'est écrit avant le premier changement.

**Parcours** : écran « Mise à jour des données » à la place des onglets ; Sauvegarde obligatoire (enveloppe dont `data` est la v1 brute) ; « Mettre à jour » inactif tant qu'elle n'a pas réussi pendant le parcours (annulation du partage exclue) ; Restaurer proposé ; rien n'est écrit avant, pas même le Taux (l'app normale ne démarre qu'après).

**Restauration** : un fichier v1 est migré par `lire` ; la confirmation l'annonce. Le résumé donne la Balance du Budget courant, le Voyage actif (nom, dates, Balance, entrées) et le nombre de Voyages archivés.

**UI** : `main.ts` découpé (`ecran-budget.ts`, `ecran-voyage.ts`, `affichage.ts`). Onglets Budget (défaut ; Balance, liste avec Transferts ⇄, Solde de départ en bas, non éditables avant BUD.15), Voyage (écran existant, nom modifiable, étiquette de source ; état vide avec Balance du Budget courant et création minimale nom + dates + devise étrangère + apport), Archives (liste simple, vide). Point sur Voyage, ⚙ et Rappel sur les trois onglets. « Terminer le voyage » retiré. `aDesDonnees` du Rappel : Voyage, archive, entrée ou Solde de départ non nul.

**Vérification** : 214 tests Vitest ; build ; parcours complet joué en Chromium headless sur `vite preview` (Taux simulé) : v1 réaliste → écran de mise à jour → bouton inactif → Sauvegarde téléchargée (v1 brute) → Mettre à jour → Budget à 0 → Voyage « Voyage USD » à la même Balance CAD → `buddybudget.trip` intacte ; annulation du partage ; Restaurer depuis le parcours ; lancement sans données ; v1 non CAD → erreur → Restauration avec copie `buddybudget.trip.illisible`.

## Comments
