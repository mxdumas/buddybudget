---
title: Sort du Voyage déjà utilisé lors du passage à la nouvelle version
labels: [wayfinder:grilling]
status: open
assignee: claude:wayfinder
claimed-at: 2026-12-06T20:30:40Z
blocked-by: [BUD.02]
---

## Question

Que devient le Voyage déjà utilisé sur le téléphone quand la nouvelle version s'installe ?

- Est-il encore actif ou déjà terminé (date de retour passée) ?
- Devient-il un Voyage archivé tel quel, ou reste-t-il actif jusqu'à ce qu'on le termine ?
- Sa Balance alimente-t-elle le solde de départ du Budget courant, alors qu'il n'a jamais été financé par lui ?
- Faut-il sauvegarder ses données (copie du localStorage) avant de déployer quoi que ce soit ?

## Context

Les données vivent dans le localStorage du cellulaire, clé `buddybudget.trip` (forme : type `Trip` de src/budget.ts). Dans la version actuelle, « Terminer le voyage » les efface (src/main.ts).

## Answer

## Comments

- 2026-12-06 (pendant BUD.01, propos du parent) : dans les faits, tout l'argent de l'enfant est passé dans le Voyage déjà utilisé ; son « budget général » est devenu la Balance de ce Voyage. Il en reste environ 8 $, qui deviendront le Solde de départ du Budget courant. Piste de réponse : on archive le Voyage et on verse sa Balance dans le Solde de départ. À confirmer : la devise des 8 $, la date de retour, et la sauvegarde du localStorage avant le déploiement.
- 2026-12-06, réponses du parent :
  1. Les ~8 $ sont en CAD. On continue en CAD.
  2. Le Voyage est terminé (date de retour passée). Faute de Budget courant, le parent y a saisi au moins un Achat qui n'a rien à voir avec le voyage. À trancher : le Voyage archivé le garde-t-il tel quel ?
  3. Sauvegarde : oui, avant tout déploiement. Le parent veut en plus s'assurer de ne jamais perdre le localStorage (et donc tout le budget) : voir la question de durabilité des données sur la Carte.
