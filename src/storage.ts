import { noterChangement } from "./appareil";
import type { Trip } from "./budget";
import { lireTexte, type EtatCourant, type ErreurLecture, type Lecture } from "./format";

const KEY = "buddybudget.trip";
const COPIE_ILLISIBLE = "buddybudget.trip.illisible";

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
 * La Restauration d'une Sauvegarde, après la confirmation du parent : remplace
 * toutes les données par `etat`, déjà passé par `lire`, sans fusion. Lève le
 * verrou d'écriture, puisque `etat` est lisible. Si le stockage était illisible,
 * sa valeur brute est d'abord copiée sous `buddybudget.trip.illisible` (seule la
 * plus récente est gardée) : on ne perd jamais ce qu'on n'a pas su lire.
 * Si une écriture échoue, l'erreur remonte et le verrou reste tel qu'il était.
 */
export function restaurer(etat: EtatCourant): void {
  const avant = lisible;
  try {
    if (!avant) {
      const brut = localStorage.getItem(KEY);
      if (brut !== null) localStorage.setItem(COPIE_ILLISIBLE, brut);
    }
    lisible = true;
    ecrire(etat);
  } catch (e) {
    lisible = avant;
    throw e;
  }
  // Toujours un changement, même vers une Sauvegarde sans Voyage.
  noterChangement(new Date());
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

/**
 * Écrit les données. Toute écriture du parent (Voyage créé, entrée ajoutée,
 * modifiée ou supprimée, Taux saisi ou récupéré) note le marqueur « changé
 * depuis » dans `buddybudget.device`, une fois l'écriture réussie.
 * Ne comptent pas comme un changement :
 * - `automatique` : la mise à jour du Taux faite par l'app seule, qui n'est pas
 *   une saisie du parent ;
 * - `null` : tout effacer (« Terminer » en v1) ; on n'invite pas le parent à
 *   sauvegarder des données vides par-dessus sa dernière bonne Sauvegarde.
 * La Restauration (`restaurer`) note toujours un changement.
 */
export function saveTrip(trip: Trip | null, origine: "parent" | "automatique" = "parent"): void {
  ecrire(trip);
  if (trip && origine === "parent") noterChangement(new Date());
}

function ecrire(trip: Trip | null): void {
  if (!lisible) throw new Error("Écriture refusée : les données stockées n'ont pas pu être lues.");
  if (trip) localStorage.setItem(KEY, JSON.stringify(trip));
  else localStorage.removeItem(KEY);
}
