/** La date locale (fuseau de l'appareil) d'un instant, en AAAA-MM-JJ. */
export const jourLocal = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
