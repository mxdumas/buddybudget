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
