// Le Budget courant : sa Balance et ses Transferts. Module pur.
//
// Les Transferts ne sont pas stockés (voir format.ts) : ils se dérivent du
// Voyage actif et des Voyages archivés.

import { toLocal } from "./budget";
import type { EntreeBudget, EtatV2, Voyage } from "./format";

/** Prélèvement, Recharge du voyage, Retour de la Balance ou Déficit reporté. */
export type Mouvement = "prelevement" | "recharge" | "retour" | "deficit";

export interface Transfert {
  voyageId: string;
  voyageNom: string;
  /** Vient d'un Voyage archivé (sinon du Voyage actif). */
  archive: boolean;
  mouvement: Mouvement;
  /** Effet sur la Balance du Budget courant, en CAD, signé. */
  montant: number;
  date: string;
  /** La Recharge qui a créé ce Transfert. */
  entreeId?: string;
}

export type LigneBudget = { type: "entree"; entree: EntreeBudget } | { type: "transfert"; transfert: Transfert };

export function transferts(etat: EtatV2): Transfert[] {
  const liste: Transfert[] = [];
  const duVoyage = (v: Voyage, archive: boolean) => {
    const base = { voyageId: v.id, voyageNom: v.name, archive };
    if (v.withdrawal !== 0) liste.push({ ...base, mouvement: "prelevement", montant: -v.withdrawal, date: v.createdAt });
    for (const e of v.entries)
      if (e.kind === "topup" && e.source === "budget")
        liste.push({ ...base, mouvement: "recharge", montant: -toLocal(e), date: e.date, entreeId: e.id });
  };
  for (const a of etat.archived) {
    duVoyage(a, true);
    if (a.outcome !== "deficit-laisse")
      liste.push({
        voyageId: a.id,
        voyageNom: a.name,
        archive: true,
        mouvement: a.outcome === "revenue" ? "retour" : "deficit",
        montant: a.transferred,
        date: a.archivedAt,
      });
  }
  if (etat.trip) duVoyage(etat.trip, false);
  return liste;
}

/** Balance du Budget courant = Solde de départ + Σ Recharges − Σ Achats + Σ Transferts (signés). */
export function balanceBudget(etat: EtatV2): number {
  let balance = etat.budget.startBalance;
  for (const e of etat.budget.entries) balance += e.kind === "topup" ? e.amount : -e.amount;
  for (const t of transferts(etat)) balance += t.montant;
  return balance;
}

/** Achats, Recharges et Transferts, du plus récent au plus ancien (le Solde de départ ferme la liste, à part). */
export function lignesBudget(etat: EtatV2): LigneBudget[] {
  const lignes: LigneBudget[] = [
    ...etat.budget.entries.map((entree): LigneBudget => ({ type: "entree", entree })),
    ...transferts(etat).map((transfert): LigneBudget => ({ type: "transfert", transfert })),
  ];
  const date = (l: LigneBudget) => (l.type === "entree" ? l.entree.date : l.transfert.date);
  // Tri stable ; les dates (AAAA-MM-JJ ou ISO) se comparent comme des chaînes, point de code par point de code.
  return lignes.sort((a, b) => (date(a) < date(b) ? 1 : date(a) > date(b) ? -1 : 0));
}

/** Y a-t-il quelque chose à sauvegarder ? Sinon, pas de Rappel. */
export function aDesDonnees(etat: EtatV2): boolean {
  return (
    etat.trip !== null || etat.archived.length > 0 || etat.budget.entries.length > 0 || etat.budget.startBalance !== 0
  );
}
