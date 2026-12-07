---
title: Recharger un Voyage depuis le Budget courant
labels: [enhancement]
status: closed
assignee: claude:orchestrateur
claimed-at: 2026-12-07T15:23:53Z
blocked-by: [BUD.18]
from: BUD.09
---

## What to build

Une Recharge de Voyage peut puiser dans le Budget courant. Voir [SPEC.md](../../../SPEC.md), « Achat et Recharge dans un Voyage ».

## Acceptance criteria

- [x] Le formulaire de Recharge propose la source : « Extérieur » par défaut ou « Budget courant », avec la Balance du Budget courant affichée.
- [x] Avec le Budget courant, un Transfert « Recharge du voyage » du montant en CAD (au Taux de la Recharge) se crée à la date de la Recharge.
- [x] Modifier la Recharge met le Transfert à jour ; la supprimer ou passer sa source à « Extérieur » le retire.
- [x] Les Recharges portent une étiquette de source dans la liste du Voyage.
- [x] Tests Vitest : Recharge en devise étrangère puisée dans le Budget courant, modification, changement de source, suppression.

## Answer

- Opérations (`operations.ts`) : `SaisieVoyage` porte une `source` facultative. Ajout : Recharge « extérieur » par défaut ou « budget » ; une source sur un Achat est refusée (erreur), une source inconnue aussi. Modification : la source change dans les deux sens ; absente, elle reste.
- Changer la devise d'une Recharge garde son Taux figé (comportement déjà en place pour toute entrée) : le montant CAD, et donc le Transfert, se recalcule avec ce Taux, jamais avec le Taux courant. Chaque entrée stocke son Taux même en CAD, donc CAD → devise étrangère reste possible.
- Conservation exacte : une Recharge puisée dans le Budget courant compte pour `montantRecharge` (CAD au Taux figé, arrondi au centime), dans son Transfert comme dans la Balance du Voyage (`enCAD` dans `budget.ts` : `balanceVoyage`, Budget/jour prévu, fin, bilan d'archive). Les Recharges extérieures et les Achats restent sans arrondi. 6 Recharges de 100 EUR à 0,7 puis la fin ramènent le Budget courant à 1000,00 $ exactement. Phrase ajoutée dans SPEC.md, « Calculs ».
- Lectures dérivées sans erreur : un montant non fini (Recharge à Taux 0 acceptée par `lire`) reste tel quel dans les Transferts, les Balances et le bilan d'archive (`auCentimeSur`) ; `balanceApresRecharge` rend NaN sans Voyage actif, avec une devise hors du Voyage ou un résultat non fini. `auCentime` vit maintenant dans `src/argent.ts` (ré-exporté par `operations.ts`).
- Formulaire : choix de source (Extérieur par défaut), Balance du Budget courant (sans le Transfert de la Recharge modifiée), et avec « Budget courant » la Balance qui en résultera (`balanceApresRecharge`, au Taux courant pour une nouvelle, au Taux figé pour une modifiée), en avertissement si négative, sans bloquer. L'aperçu se recalcule à chaque rendu tant que le dialogue est ouvert (Taux récupéré entre-temps), et l'opération lit le dernier état dessiné.
- Le dialogue d'un Transfert « Recharge du voyage » dit qu'il suit sa Recharge et mène à l'onglet Voyage ou à la fiche d'archive (déjà en place, vérifié en E2E). L'étiquette de source existait déjà dans la liste du Voyage et la fiche d'archive.
- Schéma de stockage inchangé.

## Comments
