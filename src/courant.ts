// Le Budget courant : sa Balance et ses Transferts. Module pur.
//
// Les Transferts ne sont pas stockés (voir format.ts) : ils se dérivent du
// Voyage actif et des Voyages archivés. Ce sont des lectures dérivées : elles
// ne lèvent jamais, même sur une donnée abîmée (un montant non fini reste tel
// quel), pour que l'app s'affiche toujours.
//
// Une Recharge du Voyage puisée dans le Budget courant donne un Transfert de
// `montantRecharge` : la Recharge en CAD au Taux qu'elle a figé, arrondie au
// centime. Le Voyage compte ce même montant (voir `enCAD` dans budget.ts) :
// l'argent qui part du Budget courant et y revient se conserve exactement.

import { montantRecharge } from "./budget";
import { LOCAL, type EntreeBudget, type EntreeVoyage, type EtatV2, type Voyage } from "./format";

export { montantRecharge };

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
        liste.push({ ...base, mouvement: "recharge", montant: 0 - montantRecharge(e), date: e.date, entreeId: e.id });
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

/**
 * La Balance du Budget courant dans laquelle on prélève : celle d'aujourd'hui,
 * sans le prélèvement du Voyage actif (qu'on est en train de choisir ou de
 * modifier). Sans Voyage actif, c'est la Balance du Budget courant.
 */
export function balanceDisponible(etat: EtatV2): number {
  return balanceBudget(etat) + (etat.trip?.withdrawal ?? 0);
}

/**
 * La Balance du Budget courant qui résultera d'un prélèvement de `prelevement`
 * (à la création, ou en remplacement de celui du Voyage actif). Négative :
 * l'écran l'annonce, sans bloquer.
 */
export function balanceApresPrelevement(etat: EtatV2, prelevement: number): number {
  return balanceDisponible(etat) - prelevement;
}

/**
 * La Balance du Budget courant dans laquelle une Recharge de Voyage puise :
 * celle d'aujourd'hui, sans le Transfert de la Recharge `entreeId` (qu'on est
 * en train de modifier) s'il existe. Sans `entreeId`, la Balance d'aujourd'hui.
 */
export function balanceHorsRecharge(etat: EtatV2, entreeId?: string): number {
  const propre =
    entreeId === undefined
      ? undefined
      : transferts(etat).find((t) => !t.archive && t.mouvement === "recharge" && t.entreeId === entreeId);
  return balanceBudget(etat) - (propre?.montant ?? 0);
}

/**
 * La Balance du Budget courant qui résultera d'une Recharge puisée dans le
 * Budget courant : au Taux figé de la Recharge `entreeId` si elle existe déjà
 * (une modification ne le change pas), au Taux courant du Voyage actif sinon.
 * Négative : l'écran l'annonce, sans bloquer.
 *
 * Ne lève jamais : sans Voyage actif, avec une devise hors du Voyage, un
 * montant illisible ou un résultat non fini (débordement, Taux 0), elle rend
 * NaN, que l'écran n'affiche pas.
 */
export function balanceApresRecharge(
  etat: EtatV2,
  recharge: Pick<EntreeVoyage, "amount" | "currency"> & { entreeId?: string },
): number {
  const t = etat.trip;
  if (!t || !Number.isFinite(recharge.amount)) return Number.NaN;
  if (recharge.currency !== LOCAL && recharge.currency !== t.foreign) return Number.NaN;
  const existante = recharge.entreeId === undefined ? undefined : t.entries.find((e) => e.id === recharge.entreeId);
  const rate = existante?.rate ?? t.rate.value;
  const resultat = balanceHorsRecharge(etat, recharge.entreeId) - montantRecharge({ ...recharge, rate });
  return Number.isFinite(resultat) ? resultat : Number.NaN;
}

/** Achats, Recharges et Transferts, du plus récent au plus ancien (le Solde de départ ferme la liste, à part). */
export function lignesBudget(etat: EtatV2): LigneBudget[] {
  const lignes: LigneBudget[] = [
    ...etat.budget.entries.map((entree): LigneBudget => ({ type: "entree", entree })),
    ...transferts(etat).map((transfert): LigneBudget => ({ type: "transfert", transfert })),
  ];
  const instant = (l: LigneBudget) => Date.parse(l.type === "entree" ? l.entree.date : l.transfert.date) || 0;
  // Tri stable, sur l'instant (jamais sur la chaîne). Les entrées se stockent
  // dans l'ordre de saisie et un jour choisi vaut midi local : à instant égal,
  // la liste inversée d'abord met la dernière saisie en premier.
  return lignes.reverse().sort((a, b) => instant(b) - instant(a));
}

/** Y a-t-il quelque chose à sauvegarder ? Sinon, pas de Rappel. */
export function aDesDonnees(etat: EtatV2): boolean {
  return (
    etat.trip !== null || etat.archived.length > 0 || etat.budget.entries.length > 0 || etat.budget.startBalance !== 0
  );
}
