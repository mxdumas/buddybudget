// Les opérations du parent sur l'état. Module pur : chaque opération rend un
// nouvel état et ne touche jamais celui qu'elle reçoit ; ce qui n'a pas changé
// est partagé (le Voyage actif et les Archives, ici). Une saisie invalide lève
// une erreur : rien ne doit s'écrire.
//
// BUD.15 : le Budget courant (Achats, Recharges, Solde de départ), et les
// Achats et Recharges du Voyage actif. BUD.16 : terminer le Voyage actif.

import { balanceVoyage } from "./budget";
import {
  LOCAL,
  type Currency,
  type EntreeBudget,
  type EntreeVoyage,
  type EtatV2,
  type Voyage,
  type VoyageArchive,
} from "./format";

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

// ---------- Achats et Recharges du Voyage actif ----------

/** Ce qui se saisit dans un Achat ou une Recharge de Voyage (le Taux et la source n'en font pas partie). */
export type SaisieVoyage = Pick<EntreeVoyage, "amount" | "currency" | "note" | "date">;

function voyageActif(etat: EtatV2): Voyage {
  if (!etat.trip) throw new Error("Aucun Voyage actif.");
  return etat.trip;
}

function verifierSaisieVoyage(t: Voyage, s: SaisieVoyage): SaisieVoyage {
  if (s.currency !== t.foreign && s.currency !== LOCAL) throw new Error(`Devise hors du Voyage : ${s.currency}`);
  return { currency: s.currency as Currency, ...verifierSaisie(s) };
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
 * jamais recalculé ensuite. Une Recharge vient de l'extérieur (la source
 * « Budget courant » arrive avec BUD.19).
 */
export function ajouterEntreeVoyage(
  etat: EtatV2,
  entree: SaisieVoyage & Pick<EntreeVoyage, "id" | "kind">,
): EtatV2 {
  const t = voyageActif(etat);
  if (t.entries.some((e) => e.id === entree.id)) throw new Error(`Id déjà pris : ${entree.id}`);
  const nouvelle: EntreeVoyage = {
    id: entree.id,
    kind: entree.kind,
    rate: t.rate.value,
    ...verifierSaisieVoyage(t, entree),
    ...(entree.kind === "topup" ? { source: "exterieur" as const } : {}),
  };
  return avecEntreesVoyage(etat, t, [...t.entries, nouvelle]);
}

/** Change montant, devise, note et date ; le Taux figé, le type et la source restent. */
export function modifierEntreeVoyage(etat: EtatV2, id: string, saisie: SaisieVoyage): EtatV2 {
  const t = voyageActif(etat);
  const i = indexVoyage(t, id);
  const entries = [...t.entries];
  entries[i] = { ...entries[i], ...verifierSaisieVoyage(t, saisie) };
  return avecEntreesVoyage(etat, t, entries);
}

export function supprimerEntreeVoyage(etat: EtatV2, id: string): EtatV2 {
  const t = voyageActif(etat);
  const i = indexVoyage(t, id);
  return avecEntreesVoyage(etat, t, t.entries.filter((_, j) => j !== i));
}

// ---------- Terminer le Voyage actif ----------

/** Même arrondi que `money` (Intl, deux décimales), sans symbole ni séparateur de milliers. */
const DEUX_DECIMALES = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: false,
});

/**
 * Arrondi au centime, exactement comme l'affiche `money` : c'est Intl qui
 * arrondit, ici comme à l'affichage (demi loin de zéro, sur l'écriture décimale
 * la plus courte du nombre : 1.005 → 1.01, là où `toFixed` donnerait 1.00).
 * Jamais −0.
 */
export function auCentime(n: number): number {
  if (!Number.isFinite(n)) throw new Error("Montant invalide.");
  const r = Number(DEUX_DECIMALES.format(Math.abs(n)));
  return r === 0 ? 0 : Math.sign(n) * r;
}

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
