---
title: Sort du Voyage déjà utilisé lors du passage à la nouvelle version
labels: [wayfinder:grilling]
status: closed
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

Décidé le 2026-12-06 (interrogatoire).

- **Archivé tel quel** : le Voyage déjà utilisé garde toutes ses entrées, y compris l'Achat hors voyage saisi faute de Budget courant. Rien n'est déplacé : la Balance (~8 $ CAD) tient déjà compte de cet Achat.
- **Flux normal, pas de cas spécial** : au premier lancement de la nouvelle version, l'ancien Voyage devient le Voyage actif, avec apport = son Budget initial et prélèvement = 0. Le parent le termine par « Terminer le voyage », ce qui l'archive : sa Balance revient au Budget courant par un Transfert (BUD.02), et la question du déficit s'applique comme pour tout Voyage. Le Solde de départ du Budget courant vaut 0. La règle couvre aussi le cas d'un Voyage encore actif.
- **Migration automatique et silencieuse** : ni écran ni confirmation. Elle lit l'ancienne clé `buddybudget.trip` et ne l'efface jamais : la clé reste comme filet de sécurité.
- **Sauvegarde d'abord** : le mécanisme de sauvegarde (BUD.06) sort dans une version distincte, et le parent s'en sert, avant le déploiement de la version qui migre les données.
- **Consigne au parent** : d'ici là, ne pas appuyer sur « Terminer le voyage » dans la version installée, qui efface tout.

## Comments

- 2026-12-06 (pendant BUD.01, propos du parent) : dans les faits, tout l'argent de l'enfant est passé dans le Voyage déjà utilisé ; son « budget général » est devenu la Balance de ce Voyage. Il en reste environ 8 $, qui deviendront le Solde de départ du Budget courant. Piste de réponse : on archive le Voyage et on verse sa Balance dans le Solde de départ. À confirmer : la devise des 8 $, la date de retour, et la sauvegarde du localStorage avant le déploiement.
- 2026-12-06, réponses du parent :
  1. Les ~8 $ sont en CAD. On continue en CAD.
  2. Le Voyage est terminé (date de retour passée). Faute de Budget courant, le parent y a saisi au moins un Achat qui n'a rien à voir avec le voyage. À trancher : le Voyage archivé le garde-t-il tel quel ?
  3. Sauvegarde : oui, avant tout déploiement. Le parent veut en plus s'assurer de ne jamais perdre le localStorage (et donc tout le budget) : voir la question de durabilité des données sur la Carte.

- 2026-12-07 (le parent, pendant les Livraisons) : la migration n'est pas silencieuse. L'app détecte la version et propose la mise à jour, en commençant par une Sauvegarde obligatoire. Voir SPEC.md, « Parcours de migration ». Remplace « migration automatique et silencieuse » ci-dessus ; la consigne de faire une Sauvegarde avant le déploiement n'est plus nécessaire, le parcours l'impose.
