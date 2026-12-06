---
title: "Navigation : Budget courant, Voyage actif et Voyages archivés"
labels: [wayfinder:prototype]
status: closed
assignee: claude:wayfinder
claimed-at: 2026-12-06T20:33:54Z
blocked-by: [BUD.01, BUD.02]
---

## Question

Comment passe-t-on du Budget courant au Voyage actif et aux Voyages archivés, et à quoi ressemblent ces écrans ?

- Le Budget courant est l'écran par défaut : comment le Voyage actif s'y signale-t-il et s'ouvre-t-il ?
- Le dialogue de création d'un Voyage, avec le choix de la source de l'argent.
- La liste des Voyages archivés et la vue en lecture seule d'un Voyage archivé (bilan, entrées).

Prototype jetable sur mobile à lier comme asset.

## Context

Écran actuel : un seul Voyage (src/main.ts). Archivage retenu : consultation en lecture seule dans l'app, sans export.

## Answer

Décidé le 2026-12-06 (prototype, variante A retenue sur trois). Terme mis à jour dans GLOSSARY.md (Voyage : nom).

- **Navigation par onglets** : une barre fixe en bas, trois onglets, **Budget** (écran par défaut), **Voyage** et **Archives**. Un point sur l'onglet Voyage signale un Voyage actif. Sans Voyage actif, l'onglet Voyage montre un état vide avec la Balance du Budget courant et un bouton « Créer un voyage ». Rejetées : l'accueil sur le Budget courant avec un bandeau vers le Voyage (B), et le portefeuille de cartes défilantes (C).
- **Onglet Budget** : la Balance en CAD, les boutons + Achat et + Recharge, puis une seule liste du plus récent au plus ancien où les Transferts se mêlent aux Achats et aux Recharges, marqués de l'icône ⇄, du nom du Voyage et du mouvement (Prélèvement, Recharge du voyage, Retour de la Balance, Déficit reporté). Le Solde de départ ferme la liste et se modifie en le touchant. Toucher un Transfert ne le modifie pas : un dialogue explique qu'il suit son Voyage et propose de l'ouvrir.
- **Onglet Voyage** : l'écran actuel d'un Voyage (Balance, Prévu/jour, Reste/jour, entrées, Taux, Terminer), plus une ligne « Budget initial : prélèvement + apport » avec un bouton Modifier qui met le Transfert à jour. Les Recharges portent une étiquette de source (extérieur, du Budget courant).
- **Création d'un Voyage** : **nom obligatoire**, dates, devise étrangère, prélèvement sur le Budget courant (avec le disponible affiché), apport extérieur, Budget initial calculé en direct. Prélever **plus que la Balance du Budget courant est permis** : un avertissement donne la Balance qui en résultera, sans bloquer.
- **Recharge dans un Voyage** : choix de la source, « Extérieur » par défaut ou « Budget courant » (avec sa Balance affichée).
- **Fin d'un Voyage** : un dialogue montre la Balance. Positive : elle revient au Budget courant (avant → après). Négative : choix obligatoire entre reporter le déficit sur le Budget courant et le laisser au Voyage archivé. Ensuite, retour à l'onglet Budget.
- **Onglet Archives** : la liste des Voyages archivés, du plus récent au plus ancien (nom, dates, Balance finale, nombre d'entrées). Un Voyage archivé s'ouvre en lecture seule : bandeau « archivé le … · lecture seule », bilan (Budget initial, Recharges, Achats, Balance finale), sort de la Balance (revenue, déficit reporté, déficit laissé), puis les entrées, non touchables. Retour par « ‹ Voyages archivés ».
- **Nom du Voyage déjà utilisé** (précisé le 2026-12-06) : comme il n'avait pas de nom, la migration lui donne « Voyage » suivi de sa devise étrangère (« Voyage USD »). Il est migré en Voyage actif (BUD.03), et le nom d'un Voyage actif se modifie : le parent peut donc le renommer avant de le terminer lui-même.

Prototype : branche `prototype/bud-04-navigation` (jamais fusionnée), <https://github.com/mxdumas/buddybudget/tree/prototype/bud-04-navigation>. Lancer `npm run proto`, puis `?variant=A|B|C&scenario=actif|deficit|aucun&screen=budget|trip|archives|archive`.

## Comments

- 2026-12-06 (issu de BUD.02) : écrans à couvrir. Création : champs prélèvement et apport, devise étrangère seule (devise locale fixée à CAD). Recharge dans un Voyage : choix de la source (Extérieur / Budget courant). Fin : question sur le report du déficit si la Balance est négative. Budget courant : affichage des Transferts, distincts des Achats et des Recharges, et non modifiables.
- 2026-12-06 : le Voyage déjà utilisé n'a pas de nom alors que le nom devient obligatoire. Réglé dans la réponse (nom par défaut, renommable tant que le Voyage est actif).
