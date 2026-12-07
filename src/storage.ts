import type { Trip } from "./budget";
import { lireTexte, type ErreurLecture, type Lecture } from "./format";

const KEY = "buddybudget.trip";

/** Erreur au chargement : celles de la lecture, ou un localStorage qu'on n'a pas pu consulter. */
export type ErreurChargement = ErreurLecture | { type: "stockage-inaccessible" };
export type Chargement = Extract<Lecture, { ok: true }> | { ok: false; erreur: ErreurChargement };

// Ne jamais écrire par-dessus ce qu'on ne sait pas lire (ADR 0001) :
// l'écriture reste verrouillée tant qu'une lecture n'a pas réussi.
let lisible = false;

export function loadTrip(): Chargement {
  let brut: string | null;
  try {
    brut = localStorage.getItem(KEY);
  } catch {
    // On ne sait pas ce que contient le stockage : surtout ne rien écrire.
    lisible = false;
    return { ok: false, erreur: { type: "stockage-inaccessible" } };
  }
  const lecture = lireTexte(brut);
  lisible = lecture.ok;
  return lecture;
}

/**
 * Lève le verrou d'écriture après un `lire` réussi d'une autre source que le
 * stockage : la Restauration d'une Sauvegarde (BUD.12) l'appellera avant
 * d'écrire les données du fichier. Pas encore utilisée.
 */
export function deverrouillerEcriture(): void {
  lisible = true;
}

/**
 * La valeur stockée telle quelle, pour la Sauvegarde : l'ancien Voyage ou `null`.
 * Refusée tant que le stockage n'a pas été lu avec succès.
 */
export function donneesStockees(): unknown {
  if (!lisible) throw new Error("Sauvegarde refusée : les données stockées n'ont pas pu être lues.");
  const brut = localStorage.getItem(KEY);
  return brut === null ? null : JSON.parse(brut);
}

export function saveTrip(trip: Trip | null): void {
  if (!lisible) throw new Error("Écriture refusée : les données stockées n'ont pas pu être lues.");
  if (trip) localStorage.setItem(KEY, JSON.stringify(trip));
  else localStorage.removeItem(KEY);
}
