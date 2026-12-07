---
title: Budget courant et archivage des Voyages
key: BUD
labels: [wayfinder:map]
status: closed
---

# Budget courant et archivage des Voyages

## Destination

Un SPEC.md et un GLOSSARY.md à jour qui décrivent sans ambiguïté le Budget courant (solde continu en CAD, permanent), sa cohabitation avec un Voyage actif (financement à la création, retour de la Balance à la fin) et les Voyages archivés consultables en lecture seule, y compris le sort du Voyage déjà utilisé. Prêt à être découpé en Livraisons.

## Notes

- Domaine : budget de l'enfant, suivi par le parent seul sur son cellulaire Android. PWA hors-ligne, données dans le localStorage (clé actuelle `buddybudget.trip`).
- **Données réelles en jeu** : un Voyage déjà utilisé vit sur le téléphone. Aucune décision ne doit les perdre ; dans la version actuelle, « Terminer le voyage » les efface.
- Skills : `grilling` et `domain-modeling` pour chaque interrogatoire ; GLOSSARY.md se met à jour au fil des décisions.
- Planification seulement : pas d'implémentation dans cette Carte.

## Decisions so far

- [Modèle du Budget courant : entrées, solde de départ, indicateurs](tickets/01-modele-du-budget-courant-entrees-solde-de-depart-indicateurs.md) (BUD.01) : Achat et Recharge partout, Solde de départ distinct, CAD seulement, la Balance pour seul indicateur, date modifiable.
- [Durabilité du localStorage d'une PWA sur Chrome Android](tickets/05-durabilite-du-localstorage-d-une-pwa-sur-chrome-android.md) (BUD.05) : persist() (accordé sans invite, probable pour une PWA installée) protège tout le bucket, localStorage compris, mais seulement contre l'éviction ; effacement par l'utilisateur ou perte du téléphone ne se couvrent que par une copie hors navigateur (téléchargement JSON, partage, File System Access depuis Chrome 132) ; IndexedDB n'est pas plus durable.
- [Flux d'argent entre le Budget courant et un Voyage](tickets/02-flux-d-argent-entre-le-budget-courant-et-un-voyage.md) (BUD.02) : prélèvement + apport = un seul Budget initial ; nouveau Transfert, lié à son Voyage et modifiable seulement via sa source ; une Recharge du Voyage peut puiser dans le Budget courant ; la Balance en CAD revient à la fin, et un déficit n'est reporté que si le parent le choisit ; devise locale fixée à CAD.
- [Sort du Voyage déjà utilisé lors du passage à la nouvelle version](tickets/03-sort-du-voyage-deja-utilise-lors-du-passage-a-la-nouvelle-ve.md) (BUD.03) : archivé tel quel (Achat hors voyage compris) ; migration automatique en Voyage actif (apport = Budget initial), terminé ensuite par le flux normal, d'où un Transfert et un Solde de départ à 0 ; l'ancienne clé n'est jamais effacée ; la sauvegarde sort et sert avant la version qui migre.
- [Navigation : Budget courant, Voyage actif et Voyages archivés](tickets/04-navigation-budget-courant-voyage-actif-et-voyages-archives.md) (BUD.04) : trois onglets en bas (Budget par défaut, Voyage, Archives) ; Transferts mêlés à la liste du Budget courant avec l'icône ⇄ ; nom du Voyage obligatoire et modifiable tant qu'il est actif (le Voyage migré s'appelle « Voyage USD ») ; prélèvement au-delà du Budget courant permis avec avertissement ; Voyage archivé en lecture seule avec son bilan.
- [Protection des données contre la perte du stockage local](tickets/06-protection-des-donnees-contre-la-perte-du-stockage-local.md) (BUD.06) : `persist()` à chaque lancement ; Sauvegarde JSON complète et versionnée, partagée (Drive…) ou téléchargée, depuis un écran ⚙ ; Restauration qui remplace tout, lit tous les anciens formats et propose de sauvegarder d'abord ; Rappel de sauvegarde après 7 jours de changements et à la fin d'un Voyage ; on garde le localStorage ; tout sort avant la version qui migre.
- [Sort d'un Voyage archivé : suppression, correction, réouverture](tickets/07-sort-d-un-voyage-archive-suppression-correction-reouverture.md) (BUD.07) : un Voyage archivé est définitif (ni suppression, ni correction, ni réouverture) ; une erreur se règle par un Achat ou une Recharge dans le Budget courant ; un Voyage actif se supprime après confirmation (nombre d'entrées, Sauvegarde proposée), avec tous ses Transferts.
- [Schéma de stockage et versionnage du format](tickets/08-schema-de-stockage-et-versionnage-du-format.md) (BUD.08) : une clé `buddybudget.data` avec `version` (l'ancien `buddybudget.trip` = v1), migrations enchaînées par un point d'entrée unique, copie avant migration, Sauvegarde en enveloppe fixe `{app, savedAt, data}`, données de l'appareil dans une clé à part, jamais d'écriture sur l'illisible ; ADR 0001.
- [Rédaction du SPEC.md du Budget courant et des Voyages archivés](tickets/09-redaction-du-spec-md-du-budget-courant-et-des-voyages-archiv.md) (BUD.09) : [SPEC.md](../../SPEC.md) réécrit en entier (onglets, Budget courant, Voyage actif, Archives, Sauvegarde, format v2 et migration, ordre de sortie) ; le Ticket porte récits utilisateur, modules et tests pour le découpage en Livraisons.

## Not yet specified


## Out of scope

- Export pour analyse (CSV, tableur) : l'archivage retenu est la consultation en lecture seule dans l'app. La sauvegarde et la restauration, elles, sont dans le périmètre (BUD.06, décidé le 2026-12-06).
- Synchro entre appareils, plusieurs utilisateurs.
- Entrées récurrentes (argent de poche automatique) et budget mensuel : l'enfant n'a rien de récurrent, tout roule sur la Balance (décidé dans BUD.01).
- L'implémentation : elle suit la Carte, en Livraisons.
