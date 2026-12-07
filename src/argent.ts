// L'arrondi des montants au centime, comme à l'affichage. Module pur et
// neutre : importé par les calculs (budget, courant, archives) comme par les
// opérations, sans dépendance entre eux.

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
 * Jamais −0. Lève sur un montant non fini : à réserver aux opérations, où une
 * erreur empêche d'écrire.
 */
export function auCentime(n: number): number {
  if (!Number.isFinite(n)) throw new Error("Montant invalide.");
  const r = Number(DEUX_DECIMALES.format(Math.abs(n)));
  return r === 0 ? 0 : Math.sign(n) * r;
}

/**
 * `auCentime` pour une lecture dérivée (Balance, Transfert, affichage), qui ne
 * doit jamais lever : un montant non fini (donnée abîmée, Taux 0…) est rendu
 * tel quel, et s'affiche comme tel au lieu de bloquer l'app.
 */
export function auCentimeSur(n: number): number {
  return Number.isFinite(n) ? auCentime(n) : n;
}
