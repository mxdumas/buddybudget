// Calculs d'un Voyage (actif ou archivé). Module pur.

import { auCentimeSur } from "./argent";
import { LOCAL, type EntreeV1, type EntreeVoyage, type Voyage } from "./format";

export type Phase = "before" | "during" | "after";

export interface Summary {
  phase: Phase;
  days: number;
  remainingDays: number;
  balanceLocal: number;
  balanceForeign: number;
  plannedPerDayLocal: number;
  remainingPerDayLocal: number | null;
}

const DAY_MS = 86_400_000;
const dayIndex = (ymd: string) => Math.round(Date.parse(`${ymd}T00:00:00Z`) / DAY_MS);

/** Montant d'une entrée de Voyage en CAD : converti avec le Taux de l'entrée. */
export function toLocal(entry: Pick<EntreeV1, "amount" | "currency" | "rate">): number {
  return entry.currency === LOCAL ? entry.amount : entry.amount / entry.rate;
}

/**
 * Montant en CAD d'une Recharge puisée dans le Budget courant : convertie au
 * Taux qu'elle a figé, puis arrondie au centime comme elle s'affiche. C'est le
 * montant exact de son Transfert « Recharge du voyage » : ce qui quitte le
 * Budget courant, et ce qui entre dans le Voyage. Ne lève jamais : un montant
 * non fini (Taux 0 dans une donnée lue) est rendu tel quel.
 */
export function montantRecharge(e: Pick<EntreeV1, "amount" | "currency" | "rate">): number {
  return auCentimeSur(toLocal(e));
}

/**
 * Ce qu'une entrée de Voyage compte en CAD : une Recharge du Budget courant au
 * montant de son Transfert (`montantRecharge`, arrondi), pour que l'argent qui
 * va du Budget courant au Voyage et en revient se conserve exactement ; les
 * Recharges extérieures et les Achats, convertis sans arrondi.
 */
export function enCAD(e: Pick<EntreeVoyage, "amount" | "currency" | "rate" | "kind" | "source">): number {
  return e.kind === "topup" && e.source === "budget" ? montantRecharge(e) : toLocal(e);
}

/** Budget initial = prélèvement + apport, en CAD. */
export const budgetInitial = (trip: Pick<Voyage, "withdrawal" | "contribution">): number =>
  trip.withdrawal + trip.contribution;

/**
 * Balance du Voyage en CAD : Budget initial + Σ Recharges − Σ Achats, au Taux
 * de chaque entrée (une Recharge du Budget courant au montant de son
 * Transfert : voir `enCAD`).
 */
export function balanceVoyage(trip: Pick<Voyage, "withdrawal" | "contribution" | "entries">): number {
  let balance = budgetInitial(trip);
  for (const e of trip.entries) balance += e.kind === "topup" ? enCAD(e) : -enCAD(e);
  return balance;
}

export function summarize(trip: Voyage, today: string): Summary {
  const start = dayIndex(trip.start);
  const end = dayIndex(trip.end);
  const now = dayIndex(today);
  const days = end - start + 1;

  let topups = 0;
  for (const e of trip.entries) if (e.kind === "topup") topups += enCAD(e);

  const phase: Phase = now < start ? "before" : now > end ? "after" : "during";
  const remainingDays = phase === "before" ? days : phase === "after" ? 0 : end - now + 1;
  const balanceLocal = balanceVoyage(trip);

  return {
    phase,
    days,
    remainingDays,
    balanceLocal,
    balanceForeign: balanceLocal * trip.rate.value,
    plannedPerDayLocal: (budgetInitial(trip) + topups) / days,
    remainingPerDayLocal: remainingDays > 0 ? balanceLocal / remainingDays : null,
  };
}
