// Les opérations du parent sur l'état. Module pur : chaque opération rend un
// nouvel état et ne touche jamais celui qu'elle reçoit ; ce qui n'a pas changé
// est partagé (le Voyage actif et les Archives, ici). Une saisie invalide lève
// une erreur : rien ne doit s'écrire.
//
// BUD.15 : le Budget courant (Achats, Recharges, Solde de départ).

import type { EntreeBudget, EtatV2 } from "./format";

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
