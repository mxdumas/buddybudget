# Glossaire

**Budget courant** — Le budget permanent de l'enfant hors voyage : une Balance continue en devise locale, sans période ni date de fin. Toujours présent. Ses entrées (Achats et Recharges) sont toujours en devise locale, sans Taux.
_À éviter_ : budget général, budget mensuel

**Solde de départ** — Le montant de départ du Budget courant, en devise locale, saisi une fois et modifiable ensuite. Peut valoir zéro ou être négatif. Pendant du Budget initial d'un Voyage.
_À éviter_ : solde initial, budget initial (réservé au Voyage)

**Voyage** — Une période suivie à part du Budget courant, de la date de départ à la date de retour (incluses), avec un nom (obligatoire, ex. « Paris », modifiable tant que le Voyage est actif) et sa devise étrangère. Un seul Voyage actif à la fois ; il cohabite avec le Budget courant, qui reste utilisable pendant le Voyage. À sa création, on choisit s'il est financé en partie par le Budget courant (prélèvement, permis même s'il rend la Balance du Budget courant négative) et/ou par un montant ajouté pour l'occasion (apport). Quand on le termine, sa Balance (en devise locale) revient au Budget courant par un Transfert ; si elle est négative, le parent choisit de reporter le déficit sur le Budget courant ou de le laisser au Voyage. Un Voyage actif peut être supprimé, après confirmation : ses Transferts disparaissent avec lui, et la Balance du Budget courant revient à ce qu'elle serait sans ce Voyage.

**Voyage archivé** — Un Voyage terminé, conservé et consultable en lecture seule. Définitif : il ne se supprime pas, ne se corrige pas et ne se rouvre pas. Une erreur découverte après la fin se règle par un Achat ou une Recharge dans le Budget courant.
_À éviter_ : voyage supprimé, historique

**Devise locale** — La devise du domicile : CAD. Celle du Budget courant, et celle de tout Voyage (elle ne se choisit pas).

**Devise étrangère** — La devise de la destination (ex. EUR). Devise par défaut d'un Achat et devise principale d'affichage.

**Budget initial** — Le montant de départ d'un Voyage, en devise locale : la somme du prélèvement sur le Budget courant et de l'apport extérieur. Le Voyage garde la part prélevée à titre d'information.

**Achat** — Une dépense, dans le Budget courant ou dans un Voyage : montant, devise, note facultative, date (aujourd'hui par défaut, modifiable). Dans un Voyage, la devise est étrangère par défaut. Réduit la Balance.
_À éviter_ : dépense

**Recharge** — Un ajout d'argent, dans le Budget courant ou dans un Voyage : montant, devise, note facultative, date (aujourd'hui par défaut, modifiable). Dans un Voyage, la devise est locale par défaut, et la Recharge vient de l'extérieur (par défaut) ou du Budget courant, auquel cas elle y crée un Transfert. Augmente la Balance. Toujours saisie à la main : il n'y a pas d'entrée récurrente. À ne pas confondre avec le Solde de départ ni avec le Budget initial.
_À éviter_ : revenu, allocation

**Transfert** — Un mouvement d'argent entre le Budget courant et un Voyage, inscrit dans le Budget courant et lié à son Voyage : prélèvement à la création, Recharge du Voyage puisée dans le Budget courant, retour de la Balance à la fin. Ni un Achat ni une Recharge : l'argent change seulement de poche.
_À éviter_ : virement, dépense

**Taux** — Le taux de change entre devise locale et devise étrangère. Chaque Achat et Recharge garde le Taux en vigueur au moment où il est saisi ; il ne bouge plus ensuite.

**Balance** — Ce qui reste. Dans le Budget courant : Solde de départ + Recharges − Achats ± Transferts. Dans un Voyage : Budget initial + Recharges − Achats. Peut devenir négative. Seul indicateur du Budget courant.
_À éviter_ : solde

**Budget/jour prévu** — (Budget initial + Recharges) ÷ nombre de jours du Voyage.

**Reste/jour** — Balance ÷ jours restants (aujourd'hui inclus). Indicatif : rien n'empêche de le dépasser.

**Sauvegarde** — Une copie complète des données de l'app (Budget courant, Voyage actif, Voyages archivés), datée, rangée hors du téléphone (Drive, courriel, fichier). Le parent la fait à la main.
_À éviter_ : export, backup

**Restauration** — Remplacer toutes les données de l'app par celles d'une Sauvegarde, après confirmation. Ne fusionne jamais. Accepte toute Sauvegarde, même faite par une version plus ancienne de l'app.
_À éviter_ : import, fusion

**Rappel de sauvegarde** — Un bandeau qui invite à faire une Sauvegarde quand les données ont changé depuis la dernière, et que celle-ci a plus de 7 jours ou n'a jamais eu lieu. Apparaît aussi dès qu'un Voyage se termine.
