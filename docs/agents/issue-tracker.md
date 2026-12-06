<!-- pm:begin format=1 -->
# Issue tracker : pm, format 1

Les Cartes et les Tickets de ce dépôt sont des fichiers markdown versionnés sous `wayfinder/`, menés par la CLI `pm` (`pm --help`, puis `pm <commande> --help`). Passez par elle pour toute écriture qu'elle sait faire, et lancez `pm validate <fichier>` après chaque écriture faite à la main.

## Conventions

- Une Carte par chantier : `wayfinder/<chantier>/map.md`. Son en-tête porte `title`, `key` (le code de la Carte, par exemple `WEB`), `labels: [wayfinder:map]`, `status` (`open` ou `closed`) et, au besoin, `milestone`. Ses sections : `## Destination`, `## Notes`, `## Decisions so far`, `## Not yet specified`, `## Out of scope`.
- Un fichier par Ticket : `wayfinder/<chantier>/tickets/NN-<slug>.md`. Un Ticket se cite par sa clé `CARTE.NN` (`WEB.03`), écrite `web-03` dans une branche ou un titre de PR.
- En-tête d'un Ticket, dans cet ordre : `title`, `labels`, `mode` (`AFK` ou `HITL`), `status` (`open` ou `closed`), `assignee`, `claimed-at`, `blocked-by` (des clés), `from` (la Décision qui a fait naître une Livraison), `release`, `rank`.
- `labels` porte le Type : `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, `wayfinder:task` ou `wayfinder:spec` pour une Décision, `enhancement` ou `bug` pour une Livraison. Les rôles de triage (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`) s'y ajoutent. Une spec écrite par `to-spec` porte `wayfinder:spec`.
- Corps d'une Décision : `## Question`, `## Context`, `## Answer`, `## Comments`. Corps d'une Livraison : `## What to build`, `## Acceptance criteria`, `## Answer`, `## Comments`.
- Un Ticket né hors de tout chantier va dans la Carte d'accueil `INBOX`.
- Une Livraison se travaille dans le worktree `.claude/worktrees/<clé>` que crée `pm start`, et sa PR s'ouvre par `pm pr <clé>`. Le Rang du Backlog appartient à l'humain : ne lancez pas `pm rank`, proposez sous `## Comments`.

## When a skill says "publish to the issue tracker"

Lancez `pm create --type <type> --title <titre> [--map <clé>] [--from <clé>] [--blocked-by <clés>]` : il prend le numéro suivant de la Carte et pose l'en-tête et le gabarit de la Nature. Sans `--map`, le Ticket va dans la Carte d'accueil. Remplissez ensuite le corps, puis lancez `pm validate <fichier>`. Une spec ou un document sans Carte va dans `wayfinder/<chantier>/`.

## When a skill says "fetch the relevant ticket"

Lisez le fichier. La clé `WEB.03` (ou `web-3`) désigne `wayfinder/<chantier dont map.md a key: WEB>/tickets/03-*.md` ; `pm where <clé>` dit en plus où en est son travail.

## Wayfinding operations

- **Map** : `wayfinder/<chantier>/map.md`.
- **Child ticket** : `wayfinder/<chantier>/tickets/NN-<slug>.md`, créé par `pm create --map <clé>`.
- **Blocking** : `blocked-by` dans l'en-tête. Un Ticket est débloqué quand chaque Ticket listé est `closed` et, pour une Livraison, quand sa Décision `from` l'est aussi.
- **Frontier** : `pm front [--map <clé>]`, qui tient compte des prises, des worktrees et des branches.
- **Claim** : `pm start <clé> --as claude:<session>`, avant tout travail. Il commite la prise et, pour une Livraison, crée la branche et le worktree.
- **Resolve** : écrivez la réponse sous `## Answer`, lancez `pm close <clé>` (depuis le worktree pour une Livraison), puis ajoutez une ligne (l'essentiel et un lien) à `## Decisions so far` de la Carte.
<!-- pm:end -->
