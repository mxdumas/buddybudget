---
title: "Achats, Recharges et Solde de départ du Budget courant"
labels: [enhancement]
status: open
assignee: claude:orchestrateur
claimed-at: 2026-12-07T14:43:23Z
blocked-by: [BUD.14]
from: BUD.09
---

## What to build

Rendre le Budget courant utilisable : Achats, Recharges, Solde de départ, et date modifiable partout. Voir [SPEC.md](../../../SPEC.md), « Budget courant (onglet Budget) » et « Achat et Recharge dans un Voyage ».

## Acceptance criteria

- [ ] + Achat et + Recharge dans l'onglet Budget : montant en CAD, note facultative, date (aujourd'hui par défaut, modifiable), sans devise ni Taux.
- [ ] Liste du plus récent au plus ancien ; toucher une entrée permet de la modifier ou de la supprimer ; le Solde de départ ferme la liste et se modifie en le touchant (zéro et négatif admis).
- [ ] Balance du Budget courant en CAD, en rouge si négative.
- [ ] Dans un Voyage, la date d'un Achat ou d'une Recharge devient modifiable (aujourd'hui par défaut).
- [ ] Tests Vitest : Balance du Budget courant (Solde de départ + Recharges − Achats).

## Answer

## Comments
