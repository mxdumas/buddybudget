import type { Trip } from "./budget";
import { lireTexte, type Lecture } from "./format";

const KEY = "buddybudget.trip";

// Ne jamais écrire par-dessus ce qu'on ne sait pas lire (ADR 0001) :
// l'écriture reste verrouillée tant qu'une lecture n'a pas réussi.
let lisible = false;

export function loadTrip(): Lecture {
  let lecture: Lecture;
  try {
    lecture = lireTexte(localStorage.getItem(KEY));
  } catch {
    // localStorage inaccessible : on ne sait pas ce qu'il contient.
    lecture = { ok: false, erreur: { type: "illisible" } };
  }
  lisible = lecture.ok;
  return lecture;
}

export function saveTrip(trip: Trip | null): void {
  if (!lisible) throw new Error("Écriture refusée : les données stockées n'ont pas pu être lues.");
  if (trip) localStorage.setItem(KEY, JSON.stringify(trip));
  else localStorage.removeItem(KEY);
}
