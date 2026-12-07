import { LOCAL, type Currency, type Voyage } from "./format";

/** Unités de `foreign` pour 1 unité de `local`, via Frankfurter (taux BCE). */
export async function fetchRate(local: Currency, foreign: Currency): Promise<number> {
  if (local === foreign) return 1;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.frankfurter.dev/v1/latest?base=${local}&symbols=${foreign}`,
      { signal: ctrl.signal, cache: "no-store" },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { rates: Record<string, number> };
    const rate = data.rates[foreign];
    if (!(rate > 0)) throw new Error("Taux absent");
    return rate;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Récupère le Taux du Voyage actif (CAD → devise étrangère) et le lui applique. Si le Voyage a changé
 * pendant l'attente (une Restauration l'a remplacé), rien n'est modifié :
 * `perime`. Un échec de la récupération remonte.
 */
export async function rafraichirTaux(
  voyageCourant: () => Voyage | null,
  recuperer: (local: Currency, foreign: Currency) => Promise<number> = fetchRate,
  /** Date de la récupération ; par défaut, la fin de l'attente. */
  quand?: Date,
): Promise<"aucun" | "perime" | "ok"> {
  const t = voyageCourant();
  if (!t) return "aucun";
  const value = await recuperer(LOCAL, t.foreign);
  if (voyageCourant() !== t) return "perime";
  t.rate = { value, fetchedAt: (quand ?? new Date()).toISOString(), manual: false };
  return "ok";
}
