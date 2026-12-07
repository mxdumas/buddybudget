---
title: "Sort d'un Voyage archivé : suppression, correction, réouverture"
labels: [wayfinder:grilling]
status: closed
assignee: claude:wayfinder
claimed-at: 2026-12-06T20:47:07Z
blocked-by: []
---

## Question

Un Voyage archivé (lecture seule, BUD.04) peut-il être supprimé, corrigé ou rouvert ?

- Supprimer : que deviennent ses Transferts dans le Budget courant ? La Balance du Budget courant doit-elle bouger ?
- Corriger une entrée oubliée ou fausse après la fin : est-ce permis ? Le Transfert de retour se recalcule-t-il ?
- Rouvrir un Voyage terminé trop tôt : est-ce permis, même quand un autre Voyage est actif ?

## Context

Les Transferts sont liés à leur Voyage et modifiables seulement par leur source (BUD.02). Toucher un Voyage archivé ferait donc bouger la Balance du Budget courant. Le Voyage archivé est en lecture seule avec son bilan (BUD.04). Le Voyage migré « Voyage USD » devient un Voyage actif à la migration, puis le parent le termine par le flux normal (BUD.03, BUD.04).

## Answer

Décidé le 2026-12-07 (interrogatoire). Termes mis à jour dans GLOSSARY.md (Voyage, Voyage archivé).

- **Voyage archivé définitif** : on ne peut ni le supprimer, ni corriger ses entrées, ni le rouvrir. Il reste en lecture seule pour toujours, et ses Transferts ne changent plus.
- **Erreur découverte après la fin** : on ne touche pas au Voyage archivé. Le parent ajuste le Budget courant avec un Achat ou une Recharge, au besoin.
- **Supprimer un Voyage actif** : permis, même quand le Voyage a des entrées (cas d'un Voyage créé par erreur ou utilisé pour un essai). Une confirmation donne le nombre d'entrées et propose de faire une Sauvegarde avant. Tous ses Transferts disparaissent du Budget courant (prélèvement, Recharges du voyage) : la Balance du Budget courant revient à ce qu'elle serait sans ce Voyage. Le Voyage ne va pas dans les Archives.
- **Conséquence pour le stockage (BUD.08)** : un Voyage archivé ne change plus après la fin ; seul le Voyage actif peut disparaître, avec ses Transferts.

## Comments
