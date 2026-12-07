// Les opérations du parent sur l'état. Module pur : chaque opération rend un
// nouvel état et ne touche jamais celui qu'elle reçoit ; ce qui n'a pas changé
// est partagé (le Voyage actif et les Archives, ici). Une saisie invalide lève
// une erreur : rien ne doit s'écrire.
//
// BUD.15 : le Budget courant (Achats, Recharges, Solde de départ), et les
// Achats et Recharges du Voyage actif. BUD.16 : terminer le Voyage actif.
// BUD.18 : créer un Voyage (prélèvement et apport), modifier son financement,
// le renommer. BUD.19 : la source d'une Recharge de Voyage (Extérieur ou
// Budget courant). BUD.20 : supprimer le Voyage actif.

import { auCentime } from "./argent";
import { balanceVoyage } from "./budget";
import {
  DEVISES_ETRANGERES,
  LOCAL,
  type Currency,
  type EntreeBudget,
  type EntreeVoyage,
  type EtatV2,
  type SourceRecharge,
  type Voyage,
  type VoyageArchive,
} from "./format";
import { estJour } from "./jour";

/**
 * Une opération, prête à s'appliquer : les écrans la passent à `appliquer`,
 * qui la calcule sur l'état courant au moment où le parent enregistre, jamais
 * sur celui de l'ouverture d'un dialogue. Ce qui s'est écrit entre-temps (le
 * Taux récupéré en fond) est ainsi gardé.
 */
export type Operation = (etat: EtatV2) => EtatV2;

/** Ré-export : l'arrondi vit dans `argent.ts`. */
export { auCentime } from "./argent";

/** Ce qui se modifie dans un Achat ou une Recharge du Budget courant. */
export type SaisieBudget = Pick<EntreeBudget, "amount" | "note" | "date">;

function verifierSaisie(s: SaisieBudget): SaisieBudget {
  if (!(Number.isFinite(s.amount) && s.amount > 0)) throw new Error("Le montant doit être plus grand que zéro.");
  if (Number.isNaN(Date.parse(s.date))) throw new Error("Date illisible.");
  return { amount: s.amount, note: s.note.trim(), date: s.date };
}

const avecEntrees = (etat: EtatV2, entries: EntreeBudget[]): EtatV2 => ({
  ...etat,
  budget: { ...etat.budget, entries },
});

function indexDe(etat: EtatV2, id: string): number {
  const i = etat.budget.entries.findIndex((e) => e.id === id);
  if (i < 0) throw new Error(`Entrée introuvable : ${id}`);
  return i;
}

/** + Achat / + Recharge : en CAD, sans devise ni Taux. */
export function ajouterEntreeBudget(etat: EtatV2, entree: EntreeBudget): EtatV2 {
  if (etat.budget.entries.some((e) => e.id === entree.id)) throw new Error(`Id déjà pris : ${entree.id}`);
  const nouvelle: EntreeBudget = { id: entree.id, kind: entree.kind, ...verifierSaisie(entree) };
  return avecEntrees(etat, [...etat.budget.entries, nouvelle]);
}

/** Change montant, note et date ; l'id, le type et la place dans la liste stockée restent. */
export function modifierEntreeBudget(etat: EtatV2, id: string, saisie: SaisieBudget): EtatV2 {
  const i = indexDe(etat, id);
  const entries = [...etat.budget.entries];
  entries[i] = { ...entries[i], ...verifierSaisie(saisie) };
  return avecEntrees(etat, entries);
}

export function supprimerEntreeBudget(etat: EtatV2, id: string): EtatV2 {
  const i = indexDe(etat, id);
  return avecEntrees(etat, etat.budget.entries.filter((_, j) => j !== i));
}

/** Le Solde de départ : zéro et négatif admis. */
export function modifierSoldeDepart(etat: EtatV2, solde: number): EtatV2 {
  if (!Number.isFinite(solde)) throw new Error("Solde de départ invalide.");
  return { ...etat, budget: { ...etat.budget, startBalance: solde } };
}

// ---------- Créer un Voyage, son financement, son nom ----------

/** Prélèvement sur le Budget courant et apport extérieur, en CAD. Budget initial = leur somme. */
export interface Financement {
  prelevement: number;
  apport: number;
}

/** Ce que le parent saisit pour créer un Voyage ; `id` et `maintenant` viennent de l'écran. */
export interface SaisieCreation extends Financement {
  id: string;
  nom: string;
  /** Départ et retour, AAAA-MM-JJ (ce que rend un `<input type=date>`). */
  start: string;
  end: string;
  foreign: Currency;
  /** Taux saisi ou récupéré : `manual` s'il a été saisi ou retouché à la main. */
  rate: { value: number; manual: boolean };
  /** Instant de la création : `createdAt`, la date du Transfert « Prélèvement » et celle du Taux. */
  maintenant: Date;
}

function verifierTaux(value: number): number {
  if (!(Number.isFinite(value) && value > 0)) throw new Error("Le taux doit être plus grand que zéro.");
  return value;
}

function verifierNom(nom: string): string {
  const n = nom.trim();
  if (!n) throw new Error("Le nom du voyage est obligatoire.");
  return n;
}

/**
 * Prélèvement et apport : chacun fini et ≥ 0. Le Budget initial (leur somme)
 * peut donc valoir 0 : un Voyage financé ensuite par des Recharges reste
 * possible, et la SPEC permet que l'un comme l'autre vaille 0. Prélever plus
 * que la Balance du Budget courant est permis (l'écran avertit, sans bloquer).
 */
function verifierFinancement(f: Financement): Financement {
  if (!(Number.isFinite(f.prelevement) && f.prelevement >= 0))
    throw new Error("Le prélèvement doit être un montant positif ou nul.");
  if (!(Number.isFinite(f.apport) && f.apport >= 0)) throw new Error("L'apport doit être un montant positif ou nul.");
  return { prelevement: f.prelevement, apport: f.apport };
}

/**
 * Crée le Voyage actif. Le prélèvement, s'il est non nul, fait apparaître le
 * Transfert « Prélèvement » dans le Budget courant (dérivé : voir courant.ts),
 * daté de `createdAt` = `maintenant`.
 *
 * Refus (erreur, rien ne doit s'écrire) : un Voyage déjà actif, un nom vide,
 * un départ ou un retour qui n'est pas un jour valide, un retour avant le
 * départ, une devise qui n'est pas étrangère, un prélèvement ou un apport
 * négatif ou illisible, un Taux qui n'est pas > 0, une date illisible.
 */
export function creerVoyage(etat: EtatV2, s: SaisieCreation): EtatV2 {
  if (etat.trip) throw new Error("Un voyage est déjà en cours : terminez-le avant d'en créer un autre.");
  const name = verifierNom(s.nom);
  if (!estJour(s.start)) throw new Error("Date de départ invalide.");
  if (!estJour(s.end)) throw new Error("Date de retour invalide.");
  if (s.end < s.start) throw new Error("La date de retour doit être le jour du départ ou après.");
  if (!(DEVISES_ETRANGERES as readonly string[]).includes(s.foreign)) throw new Error(`Devise étrangère invalide : ${s.foreign}`);
  verifierTaux(s.rate.value);
  const { prelevement, apport } = verifierFinancement(s);
  if (Number.isNaN(s.maintenant.getTime())) throw new Error("Date de création illisible.");
  const maintenant = s.maintenant.toISOString();
  const trip: Voyage = {
    id: s.id,
    name,
    start: s.start,
    end: s.end,
    foreign: s.foreign,
    rate: { value: s.rate.value, fetchedAt: maintenant, manual: s.rate.manual },
    withdrawal: prelevement,
    contribution: apport,
    createdAt: maintenant,
    entries: [],
  };
  return { ...etat, trip };
}

/**
 * Change le prélèvement et l'apport du Voyage actif. Le Transfert « Prélèvement »
 * suit (créé s'il passe de 0 à plus, retiré s'il revient à 0) et garde sa date,
 * `createdAt`, qui ne change jamais. La Balance et le Budget/jour prévu suivent.
 */
export function modifierFinancement(etat: EtatV2, financement: Financement): EtatV2 {
  const t = voyageActif(etat);
  const { prelevement, apport } = verifierFinancement(financement);
  return { ...etat, trip: { ...t, withdrawal: prelevement, contribution: apport } };
}

/** Renomme le Voyage actif (nom nettoyé, obligatoire). */
export function renommerVoyage(etat: EtatV2, nom: string): EtatV2 {
  const t = voyageActif(etat);
  return { ...etat, trip: { ...t, name: verifierNom(nom) } };
}

/**
 * Le Taux courant du Voyage actif, saisi (`manual`) ou récupéré à la demande
 * du parent, daté de `maintenant`. Les entrées déjà saisies gardent leur Taux.
 */
export function modifierTaux(etat: EtatV2, taux: { value: number; manual: boolean; maintenant: Date }): EtatV2 {
  const t = voyageActif(etat);
  const value = verifierTaux(taux.value);
  if (Number.isNaN(taux.maintenant.getTime())) throw new Error("Date du taux illisible.");
  return { ...etat, trip: { ...t, rate: { value, fetchedAt: taux.maintenant.toISOString(), manual: taux.manual } } };
}

// ---------- Achats et Recharges du Voyage actif ----------

/**
 * Ce qui se saisit dans un Achat ou une Recharge de Voyage. Le Taux n'en fait
 * jamais partie : il est figé à l'ajout. La source ne vaut que pour une
 * Recharge ; absente, elle vaut « Extérieur » à l'ajout et ne change pas à la
 * modification.
 */
export type SaisieVoyage = Pick<EntreeVoyage, "amount" | "currency" | "note" | "date"> & {
  source?: SourceRecharge;
};

const SOURCES: readonly SourceRecharge[] = ["exterieur", "budget"];

function voyageActif(etat: EtatV2): Voyage {
  if (!etat.trip) throw new Error("Aucun Voyage actif.");
  return etat.trip;
}

function verifierSaisieVoyage(t: Voyage, s: SaisieVoyage): Pick<EntreeVoyage, "amount" | "currency" | "note" | "date"> {
  if (s.currency !== t.foreign && s.currency !== LOCAL) throw new Error(`Devise hors du Voyage : ${s.currency}`);
  return { currency: s.currency as Currency, ...verifierSaisie(s) };
}

/** La source à garder : seule une Recharge en a une, et elle doit être connue. */
function verifierSource(kind: EntreeVoyage["kind"], source: SourceRecharge | undefined): SourceRecharge | undefined {
  if (source === undefined) return undefined;
  if (kind !== "topup") throw new Error("Un Achat n'a pas de source : seule une Recharge en a une.");
  if (!SOURCES.includes(source)) throw new Error(`Source de Recharge inconnue : ${String(source)}`);
  return source;
}

const avecEntreesVoyage = (etat: EtatV2, t: Voyage, entries: EntreeVoyage[]): EtatV2 => ({
  ...etat,
  trip: { ...t, entries },
});

function indexVoyage(t: Voyage, id: string): number {
  const i = t.entries.findIndex((e) => e.id === id);
  if (i < 0) throw new Error(`Entrée introuvable : ${id}`);
  return i;
}

/**
 * + Achat / + Recharge dans le Voyage actif : l'entrée garde le Taux courant,
 * jamais recalculé ensuite. Une Recharge vient de l'extérieur par défaut, ou
 * du Budget courant (`source: "budget"`) : elle y fait alors apparaître un
 * Transfert « Recharge du voyage » (dérivé, voir courant.ts), en CAD au Taux
 * de la Recharge, à sa date. Puiser plus que la Balance du Budget courant est
 * permis. Un Achat n'a jamais de source.
 */
export function ajouterEntreeVoyage(
  etat: EtatV2,
  entree: SaisieVoyage & Pick<EntreeVoyage, "id" | "kind">,
): EtatV2 {
  const t = voyageActif(etat);
  if (t.entries.some((e) => e.id === entree.id)) throw new Error(`Id déjà pris : ${entree.id}`);
  const source = verifierSource(entree.kind, entree.source);
  const nouvelle: EntreeVoyage = {
    id: entree.id,
    kind: entree.kind,
    rate: t.rate.value,
    ...verifierSaisieVoyage(t, entree),
    ...(entree.kind === "topup" ? { source: source ?? "exterieur" } : {}),
  };
  return avecEntreesVoyage(etat, t, [...t.entries, nouvelle]);
}

/**
 * Change montant, devise, note, date et, pour une Recharge, la source (dans
 * les deux sens) ; l'id, le type et le Taux figé restent. Le Transfert d'une
 * Recharge du Budget courant suit (montant, date), disparaît si elle passe à
 * « Extérieur » et apparaît si elle passe à « Budget courant ».
 *
 * Changer la devise garde le Taux figé de l'entrée : le montant CAD se
 * recalcule avec ce Taux-là, jamais avec le Taux courant (une entrée n'est
 * jamais recalculée au Taux du jour). Chaque entrée stocke son Taux même en
 * CAD, ce qui rend le passage CAD → devise étrangère toujours possible.
 */
export function modifierEntreeVoyage(etat: EtatV2, id: string, saisie: SaisieVoyage): EtatV2 {
  const t = voyageActif(etat);
  const i = indexVoyage(t, id);
  const source = verifierSource(t.entries[i].kind, saisie.source);
  const entries = [...t.entries];
  entries[i] = { ...entries[i], ...verifierSaisieVoyage(t, saisie), ...(source ? { source } : {}) };
  return avecEntreesVoyage(etat, t, entries);
}

export function supprimerEntreeVoyage(etat: EtatV2, id: string): EtatV2 {
  const t = voyageActif(etat);
  const i = indexVoyage(t, id);
  return avecEntreesVoyage(etat, t, t.entries.filter((_, j) => j !== i));
}

// ---------- Terminer le Voyage actif ----------

/** Sort d'une Balance négative : le parent doit choisir. */
export type SortDeficit = "deficit-reporte" | "deficit-laisse";

/**
 * La Balance du Voyage actif telle que la fin la traite : en CAD, au Taux
 * propre de chaque entrée (jamais au Taux du jour), arrondie au centime.
 * C'est le montant affiché au parent et celui qui revient au Budget courant.
 */
export function balanceDeFin(etat: EtatV2): number {
  return auCentime(balanceVoyage(voyageActif(etat)));
}

/**
 * Termine le Voyage actif : il passe, figé et entier, à la fin des Archives,
 * avec sa date d'archivage (`maintenant`) et le sort de sa Balance ; `trip`
 * devient `null`.
 *
 * - Balance ≥ 0 : `revenue`, `transferred` = Balance (« Retour de la Balance »).
 *   Aucun sort à donner.
 * - Balance < 0 : `sort` obligatoire. `deficit-reporte` : `transferred` =
 *   Balance, négative (« Déficit reporté ») ; `deficit-laisse` : 0, le Budget
 *   courant ne bouge pas.
 *
 * Arrondi : la Balance est arrondie au centime (`balanceDeFin`) avant tout.
 * Le Transfert vaut donc exactement le montant affiché dans le dialogue, et la
 * Balance du Budget courant augmente exactement de ce montant. Une Balance
 * négative de moins d'un demi-centime s'affiche 0,00 $ : elle revient comme une
 * Balance nulle. Les entrées, elles, ne sont jamais arrondies.
 *
 * Refus (erreur, rien ne doit s'écrire) : aucun Voyage actif, date invalide,
 * Balance négative sans sort, sort de déficit pour une Balance qui ne l'est pas.
 */
export function terminerVoyage(etat: EtatV2, options: { maintenant: Date; sort?: SortDeficit }): EtatV2 {
  const t = voyageActif(etat);
  const { maintenant, sort } = options;
  if (Number.isNaN(maintenant.getTime())) throw new Error("Date de fin illisible.");
  const balance = balanceDeFin(etat);
  let fin: Pick<VoyageArchive, "outcome" | "transferred">;
  if (balance >= 0) {
    if (sort !== undefined) throw new Error("La Balance n'est pas négative : elle revient au Budget courant.");
    fin = { outcome: "revenue", transferred: balance };
  } else if (sort === "deficit-reporte") {
    fin = { outcome: "deficit-reporte", transferred: balance };
  } else if (sort === "deficit-laisse") {
    fin = { outcome: "deficit-laisse", transferred: 0 };
  } else {
    throw new Error("Balance négative : choisissez de reporter le déficit ou de le laisser au voyage.");
  }
  const archive: VoyageArchive = { ...t, archivedAt: maintenant.toISOString(), ...fin };
  return { ...etat, trip: null, archived: [...etat.archived, archive] };
}

// ---------- Supprimer le Voyage actif ----------

/**
 * Supprime le Voyage actif, créé par erreur ou pour un essai, même s'il a des
 * entrées : `trip` devient `null`. Ses Transferts (prélèvement, Recharges
 * puisées dans le Budget courant) étant dérivés, ils disparaissent avec lui, et
 * la Balance du Budget courant revient à ce qu'elle serait sans ce Voyage.
 * Il ne va pas dans les Archives, qui restent telles quelles.
 *
 * Il n'existe aucune opération qui supprime un Voyage archivé : il est définitif.
 *
 * Refus (erreur, rien ne doit s'écrire) : aucun Voyage actif.
 */
export function supprimerVoyage(etat: EtatV2): EtatV2 {
  voyageActif(etat);
  return { ...etat, trip: null };
}
