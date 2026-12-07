// Format des données stockées, et lecture sûre : le point d'entrée unique de l'ADR 0001.
// Module pur : il ne touche ni au localStorage ni au DOM.
//
// `lire` détecte la version de la donnée, la valide, puis la fait passer par la
// chaîne de migrations vN → vN+1 jusqu'à la version courante. Une migration peut
// échouer (la v1 → v2 refuse un Voyage non CAD) : la lecture s'arrête alors au
// premier échec. Le succès rend la version source, pour que le lanceur décide du
// parcours (une donnée plus ancienne n'est jamais migrée en silence au lancement).
//
// Pour ajouter une v3 : écrire son type et son valideur, la migration 2 → 3,
// monter VERSION_COURANTE et le type EtatCourant. `lire` ne change pas, et
// aucune étape existante n'est jamais retirée.

// ====================================================================
// Types communs
// ====================================================================

export const CURRENCIES = ["CAD", "USD", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** La devise locale : CAD, partout. Elle ne se choisit pas. */
export const LOCAL = "CAD" satisfies Currency;

/** Devises étrangères qu'on peut choisir à la création d'un Voyage (liste facile à étendre). */
export const DEVISES_ETRANGERES = CURRENCIES.filter((c) => c !== LOCAL);

/** Taux : unités de devise étrangère pour 1 unité de devise locale. */
export interface Rate {
  value: number;
  /** Date de la dernière récupération (ou saisie), ISO 8601. */
  fetchedAt: string;
  /** Forcé à la main : remplace le courant jusqu'à la prochaine récupération réussie. */
  manual: boolean;
}

// ====================================================================
// Version 1 : l'ancien format, sous `buddybudget.trip`, sans champ `version`
// ====================================================================

export interface EntreeV1 {
  id: string;
  kind: "purchase" | "topup";
  amount: number;
  currency: Currency;
  /** Taux figé au moment de la saisie. */
  rate: number;
  note: string;
  /** ISO 8601 (date-heure). */
  date: string;
}

export interface VoyageV1 {
  start: string;
  end: string;
  initialBudget: number;
  local: Currency;
  foreign: Currency;
  rate: Rate;
  entries: EntreeV1[];
}

/** Un seul Voyage, ou `null` (aucun Voyage, ou clé absente). */
export type EtatV1 = VoyageV1 | null;

// ====================================================================
// Version 2 : sous `buddybudget.data`, réécrite en entier à chaque changement
// ====================================================================
//
// {
//   version: 2,
//   budget:   { startBalance, entries: EntreeBudget[] },   // le Budget courant, toujours là
//   trip:     Voyage | null,                               // le Voyage actif (un seul)
//   archived: VoyageArchive[],                              // les Voyages archivés, définitifs
// }
//
// Montants : nombres en CAD sauf mention contraire, jamais arrondis au stockage.
// Dates (`date`, `createdAt`) : AAAA-MM-JJ, ou date-heure ISO 8601 (les entrées
// de la v1 en ont une) ; dates de Voyage (`start`, `end`) : AAAA-MM-JJ.
//
// Les Transferts ne sont PAS stockés : ils se dérivent du Voyage actif et des
// Voyages archivés (voir `courant.ts`) :
// - Prélèvement : `-withdrawal`, à `createdAt`, s'il est non nul ;
// - Recharge du voyage : chaque Recharge de source `budget`, `-` son montant
//   en CAD (au Taux de la Recharge), à sa date ;
// - Retour de la Balance / Déficit reporté : `transferred`, à `archivedAt`,
//   selon `outcome` (rien pour `deficit-laisse`).
// Ils ne peuvent donc pas se désynchroniser de leur Voyage, et ceux d'un Voyage
// archivé ne bougent plus, puisque ce Voyage ne change plus.

/** Achat ou Recharge du Budget courant : en CAD, sans devise ni Taux. */
export interface EntreeBudget {
  id: string;
  kind: "purchase" | "topup";
  /** CAD, positif. */
  amount: number;
  note: string;
  date: string;
}

/** D'où vient l'argent d'une Recharge de Voyage. `budget` crée un Transfert dans le Budget courant. */
export type SourceRecharge = "exterieur" | "budget";

/** Achat ou Recharge d'un Voyage : mêmes champs qu'en v1, plus la source d'une Recharge. */
export interface EntreeVoyage extends EntreeV1 {
  /** Présente sur une Recharge, absente sur un Achat. */
  source?: SourceRecharge;
}

export interface Voyage {
  id: string;
  /** Obligatoire, modifiable tant que le Voyage est actif. */
  name: string;
  /** Départ et retour, AAAA-MM-JJ, inclus. */
  start: string;
  end: string;
  /** Devise étrangère ; la devise locale est toujours CAD. */
  foreign: Currency;
  /** Taux courant. */
  rate: Rate;
  /** Prélèvement sur le Budget courant (CAD, ≥ 0). Budget initial = withdrawal + contribution. */
  withdrawal: number;
  /** Apport extérieur (CAD, ≥ 0). */
  contribution: number;
  /** Date de création : celle du Transfert « Prélèvement ». */
  createdAt: string;
  entries: EntreeVoyage[];
}

/** Sort de la Balance à la fin du Voyage. */
export type SortBalance = "revenue" | "deficit-reporte" | "deficit-laisse";

/** Un Voyage terminé : tout le Voyage, figé, plus sa fin. Il ne change plus jamais. */
export interface VoyageArchive extends Voyage {
  /** Date de la fin, ISO 8601 : celle du Transfert de retour ou de déficit. */
  archivedAt: string;
  outcome: SortBalance;
  /**
   * Montant passé au Budget courant à la fin, en CAD, signé : la Balance (≥ 0)
   * pour `revenue`, la Balance (< 0) pour `deficit-reporte`, 0 pour
   * `deficit-laisse`. Stocké plutôt que recalculé : le Transfert d'un Voyage
   * archivé ne doit plus bouger, même si le calcul change un jour.
   */
  transferred: number;
}

export interface BudgetCourant {
  /** Solde de départ, CAD ; zéro ou négatif admis. */
  startBalance: number;
  entries: EntreeBudget[];
}

export interface EtatV2 {
  version: 2;
  budget: BudgetCourant;
  trip: Voyage | null;
  /** Dans l'ordre d'archivage. */
  archived: VoyageArchive[];
}

export type EtatCourant = EtatV2;
export const VERSION_COURANTE = 2;

/** L'état d'un premier lancement : Budget courant à 0, ni Voyage ni archive. */
export const etatVide = (): EtatV2 => ({
  version: 2,
  budget: { startBalance: 0, entries: [] },
  trip: null,
  archived: [],
});

// ====================================================================
// Lecture
// ====================================================================

export type ErreurLecture =
  | { type: "illisible" }
  | { type: "version-inconnue" }
  | { type: "version-trop-recente"; version: number };

export type Lecture =
  | { ok: true; /** Version de la donnée lue, avant migration. */ version: number; etat: EtatCourant }
  | { ok: false; erreur: ErreurLecture };

/** Résultat d'une étape de migration : l'état de la version suivante, ou une erreur. */
type Migration = (etat: unknown) => { ok: true; etat: unknown } | { ok: false; erreur: ErreurLecture };

/** Valideur de chaque version connue : la donnée a-t-elle la forme de cette version ? */
const valideurs: Record<number, (donnee: unknown) => boolean> = {
  1: estEtatV1,
  2: estEtatV2,
};

/** Migration de la version n vers n + 1, rangée sous n. Aucune n'est jamais retirée. */
const migrations: Record<number, Migration> = {
  1: (etat) => migrerV1versV2(etat as EtatV1),
};

/**
 * Lit une donnée déjà parsée (contenu d'une clé, ou `data` d'une Sauvegarde)
 * et la mène jusqu'à la version courante.
 */
export function lire(donnee: unknown): Lecture {
  const version = versionDe(donnee);
  if (version === undefined) return echec({ type: "version-inconnue" });
  if (version > VERSION_COURANTE) return echec({ type: "version-trop-recente", version });

  const valide = valideurs[version];
  if (!valide) return echec({ type: "version-inconnue" });
  if (!valide(donnee)) return echec({ type: "illisible" });

  let etat = donnee;
  for (let v = version; v < VERSION_COURANTE; v++) {
    const etape = migrations[v](etat);
    if (!etape.ok) return echec(etape.erreur);
    etat = etape.etat;
  }
  return { ok: true, version, etat: etat as EtatCourant };
}

/** Lit la valeur brute d'une clé du localStorage : `null` quand la clé est absente. */
export function lireTexte(texte: string | null): Lecture {
  if (texte === null) return lire(null);
  let donnee: unknown;
  try {
    donnee = JSON.parse(texte);
  } catch {
    return echec({ type: "illisible" });
  }
  return lire(donnee);
}

// ====================================================================
// Migration v1 → v2 (pure : ne modifie pas la donnée reçue)
// ====================================================================

/**
 * Solde de départ 0, aucune entrée au Budget courant. L'ancien Voyage, s'il
 * existe, devient le Voyage actif « Voyage <devise étrangère> » : apport =
 * Budget initial, prélèvement = 0, Recharges de source `exterieur`, entrées
 * intactes (même celles hors voyage), Taux courant gardé. Sa date de création
 * est la plus ancienne date connue (départ ou entrée) : comme le prélèvement
 * est nul, elle ne crée aucun Transfert. Une devise locale autre que CAD est
 * refusée comme illisible.
 */
function migrerV1versV2(v1: EtatV1): ReturnType<Migration> {
  if (v1 === null) return { ok: true, etat: etatVide() };
  if (v1.local !== LOCAL) return { ok: false, erreur: { type: "illisible" } };
  const createdAt = v1.entries.reduce((min, e) => (e.date.slice(0, 10) < min ? e.date.slice(0, 10) : min), v1.start);
  const etat: EtatV2 = {
    ...etatVide(),
    trip: {
      id: "voyage-v1",
      name: `Voyage ${v1.foreign}`,
      start: v1.start,
      end: v1.end,
      foreign: v1.foreign,
      rate: { ...v1.rate },
      withdrawal: 0,
      contribution: v1.initialBudget,
      createdAt,
      entries: v1.entries.map((e) => (e.kind === "topup" ? { ...e, source: "exterieur" } : { ...e })),
    },
  };
  return { ok: true, etat };
}

// ====================================================================
// Détection de version
// ====================================================================

/**
 * La v1 n'a pas de champ `version` (et `null` veut dire « aucun Voyage »).
 * Ailleurs, la version doit être un entier ≥ 2 ; sinon elle est inconnue (`undefined`).
 * Un champ `version: 1` est aussi inconnu : la v1 ne le porte jamais.
 */
function versionDe(donnee: unknown): number | undefined {
  if (!estObjet(donnee) || !("version" in donnee)) return 1;
  const v = donnee.version;
  return typeof v === "number" && Number.isInteger(v) && v >= 2 ? v : undefined;
}

// ====================================================================
// Forme de la v1
// ====================================================================

function estEtatV1(donnee: unknown): boolean {
  return donnee === null || estVoyageV1(donnee);
}

function estVoyageV1(d: unknown): boolean {
  return (
    estObjet(d) &&
    typeof d.start === "string" &&
    typeof d.end === "string" &&
    estNombre(d.initialBudget) &&
    estDevise(d.local) &&
    estDevise(d.foreign) &&
    estTaux(d.rate) &&
    Array.isArray(d.entries) &&
    d.entries.every(estEntreeV1)
  );
}

function estEntreeV1(e: unknown): e is Record<string, any> {
  return (
    estObjet(e) &&
    typeof e.id === "string" &&
    (e.kind === "purchase" || e.kind === "topup") &&
    estNombre(e.amount) &&
    estDevise(e.currency) &&
    estNombre(e.rate) &&
    typeof e.note === "string" &&
    typeof e.date === "string"
  );
}

// ====================================================================
// Forme de la v2
// ====================================================================

function estEtatV2(d: unknown): boolean {
  return (
    estObjet(d) &&
    d.version === 2 &&
    estObjet(d.budget) &&
    estNombre(d.budget.startBalance) &&
    Array.isArray(d.budget.entries) &&
    d.budget.entries.every(estEntreeBudget) &&
    (d.trip === null || estVoyage(d.trip)) &&
    Array.isArray(d.archived) &&
    d.archived.every(estVoyageArchive)
  );
}

function estEntreeBudget(e: unknown): boolean {
  return (
    estObjet(e) &&
    typeof e.id === "string" &&
    (e.kind === "purchase" || e.kind === "topup") &&
    estNombre(e.amount) &&
    typeof e.note === "string" &&
    typeof e.date === "string"
  );
}

function estEntreeVoyage(e: unknown): boolean {
  if (!estEntreeV1(e)) return false;
  return e.kind === "topup" ? e.source === "exterieur" || e.source === "budget" : !("source" in e);
}

function estVoyage(d: unknown): d is Record<string, any> {
  return (
    estObjet(d) &&
    typeof d.id === "string" &&
    typeof d.name === "string" &&
    typeof d.start === "string" &&
    typeof d.end === "string" &&
    estDevise(d.foreign) &&
    estTaux(d.rate) &&
    estNombre(d.withdrawal) &&
    estNombre(d.contribution) &&
    typeof d.createdAt === "string" &&
    Array.isArray(d.entries) &&
    d.entries.every(estEntreeVoyage)
  );
}

function estVoyageArchive(d: unknown): boolean {
  return (
    estVoyage(d) &&
    typeof d.archivedAt === "string" &&
    (d.outcome === "revenue" || d.outcome === "deficit-reporte" || d.outcome === "deficit-laisse") &&
    estNombre(d.transferred)
  );
}

// ====================================================================
// Utilitaires
// ====================================================================

const echec = (erreur: ErreurLecture): Lecture => ({ ok: false, erreur });

const estObjet = (x: unknown): x is Record<string, any> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

const estNombre = (x: unknown): x is number => typeof x === "number";

const estDevise = (x: unknown) => (CURRENCIES as readonly unknown[]).includes(x);

const estTaux = (r: unknown) =>
  estObjet(r) && estNombre(r.value) && typeof r.fetchedAt === "string" && typeof r.manual === "boolean";
