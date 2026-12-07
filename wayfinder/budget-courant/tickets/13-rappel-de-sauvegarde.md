---
title: Rappel de sauvegarde
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T13:50:44Z
blocked-by: [BUD.11]
from: BUD.09
---

## What to build

Le bandeau qui invite à sauvegarder. Voir [SPEC.md](../../../SPEC.md), « Rappel de sauvegarde ». Le déclenchement à la fin d'un Voyage vient avec BUD.16 (la fin actuelle efface tout).

## Acceptance criteria

- [x] Toute écriture des données marque « changé depuis » dans `buddybudget.device`, sauf la mise à jour automatique du Taux et l'effacement complet (« Terminer » en v1) : voir `## Answer`.
- [x] Le bandeau s'affiche quand les données ont changé depuis la dernière Sauvegarde et que celle-ci a plus de 7 jours ou n'a jamais eu lieu ; il mène à l'écran ⚙.
- [x] Le bandeau se ferme jusqu'au lendemain.
- [x] La décision d'afficher vit dans un module pur `rappel` ; tests Vitest : jamais sauvegardé, moins de 7 jours, plus de 7 jours sans changement, plus de 7 jours avec changement, fermé aujourd'hui, Restauration.

## Answer

- Le marqueur « changé depuis » est noté au point d'écriture : `storage.saveTrip` appelle `noterChangement` après chaque écriture réussie (création, entrées, Taux saisi ou récupéré à la main) ; `restaurer` le note toujours, même vers une Sauvegarde sans Voyage. Une écriture refusée par le verrou ou échouée ne note rien.
- Exception au critère « toute écriture » : `saveTrip(null)`, l'effacement complet que fait « Terminer » en v1, ne note pas de changement. On n'invite pas le parent à sauvegarder des données vides par-dessus sa dernière bonne Sauvegarde. La fin d'un Voyage avec archives (BUD.16) écrira des données non vides et forcera le Rappel.
- La mise à jour automatique du Taux (`refreshRate`, en fond) passe `saveTrip(trip, "automatique")` et ne compte pas : ce n'est pas une saisie du parent, et le Rappel reviendrait à chaque ouverture en ligne.
- `src/rappel.ts`, pur : `afficherRappel(appareil, maintenant)`. Ordre : fermé aujourd'hui ou « demain » (date locale ; « demain » tolère une fermeture faite sous un fuseau en avance) → caché ; forcé → visible ; sinon changé depuis la dernière Sauvegarde et (jamais sauvegardé ou plus de 7 × 24 h). Une dernière Sauvegarde datée dans le futur (horloge corrigée) est traitée comme ancienne : tout changement noté suffit alors.
- `buddybudget.device` gagne `rappelFerme` (AAAA-MM-JJ local, posé par `fermerRappel`) et `rappelForce` (`true`, posé par `forcerRappel`, qui efface aussi une fermeture du jour ; levé par `noterSauvegarde`). Valeurs illisibles ignorées. `forcerRappel` est prêt pour la fin d'un Voyage (BUD.16), pas encore appelé.
- Sans aucune donnée (aucun Voyage, ex. après « Terminer » en v1), le Rappel ne s'affiche jamais, même forcé ou avec un changement ancien : `afficherRappel` reçoit `aDesDonnees`, et le marqueur n'est pas touché.
- Bandeau en haut de l'écran du Voyage et de l'écran de démarrage ; « Sauvegarder… » mène à l'écran ⚙, ✕ ferme jusqu'au lendemain. Absent de l'écran ⚙ (on y est déjà) et de l'écran d'erreur de lecture. Réévalué à chaque rendu : il disparaît au retour d'une Sauvegarde réussie et revient au lendemain (rendu au retour au premier plan). Il n'écrit que dans `buddybudget.device`.
- Vérifié en Chromium headless : création → bandeau, ✕ → caché après rechargement, fermé un autre jour → revient, Sauvegarde → disparaît, achat après Sauvegarde récente → rien, Sauvegarde de 8 jours + changement → bandeau, Taux auto → marqueur inchangé, écran d'erreur → pas de bandeau.

## Comments
