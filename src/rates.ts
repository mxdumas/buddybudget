import { LOCAL, type Currency, type EtatV2 } from "./format";
import { modifierTaux } from "./operations";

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
 * Récupère le Taux du Voyage actif (CAD → devise étrangère) et rend le dernier
 * état (`etatCourant()` relu après l'attente) avec ce Taux, sans jamais
 * modifier un état existant : ce qui a été écrit pendant l'attente est gardé.
 * Si le Voyage a changé pendant l'attente (supprimé, ou remplacé par une
 * Restauration, ou d'une autre devise) ou si son Taux a changé (saisi à la
 * main par le parent pendant l'attente), rien n'est appliqué : `perime`.
 * Un échec de la récupération remonte.
 */
export async function rafraichirTaux(
  etatCourant: () => EtatV2,
  recuperer: (local: Currency, foreign: Currency) => Promise<number> = fetchRate,
  /** Date de la récupération ; par défaut, la fin de l'attente. */
  quand?: Date,
): Promise<"aucun" | "perime" | EtatV2> {
  const t = etatCourant().trip;
  if (!t) return "aucun";
  const value = await recuperer(LOCAL, t.foreign);
  const etat = etatCourant();
  const apres = etat.trip;
  if (
    apres?.id !== t.id ||
    apres.foreign !== t.foreign ||
    apres.rate.value !== t.rate.value ||
    apres.rate.fetchedAt !== t.rate.fetchedAt ||
    apres.rate.manual !== t.rate.manual
  )
    return "perime";
  return modifierTaux(etat, { value, manual: false, maintenant: quand ?? new Date() });
}
