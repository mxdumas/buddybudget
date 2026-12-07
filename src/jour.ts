/** La date locale (fuseau de l'appareil) d'un instant, en AAAA-MM-JJ. */
export const jourLocal = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Un jour choisi par le parent (AAAA-MM-JJ), stocké comme l'instant de midi
 * local ce jour-là, en ISO UTC : `jourLocal` le relit comme le même jour, dans
 * tout fuseau à moins de 12 h de celui de la saisie.
 */
export const instantDuJour = (ymd: string): string => {
  const [a, m, j] = ymd.split("-").map(Number);
  return new Date(a, m - 1, j, 12).toISOString();
};

/** Un jour AAAA-MM-JJ qui existe (ce que rend un `<input type=date>` rempli). */
export const estJour = (ymd: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [a, m, j] = ymd.split("-").map(Number);
  return jourLocal(new Date(a, m - 1, j)) === ymd;
};

/**
 * La date à stocker pour un jour choisi dans un formulaire : midi local de ce
 * jour. À la modification d'une entrée, si le jour n'a pas changé, l'instant
 * d'origine est gardé (l'ordre de la liste ne bouge pas pour rien).
 */
export function dateSaisie(ymd: string, ancienne?: string): string {
  if (!estJour(ymd)) throw new Error(`Jour invalide : ${ymd}`);
  if (ancienne !== undefined && !Number.isNaN(Date.parse(ancienne)) && jourLocal(new Date(ancienne)) === ymd)
    return ancienne;
  return instantDuJour(ymd);
}

/** La valeur d'un `<input type=date>` pour une date stockée : son jour local ("" si illisible). */
export function jourDuChamp(instant: string): string {
  const d = new Date(instant);
  return Number.isNaN(d.getTime()) ? "" : jourLocal(d);
}
