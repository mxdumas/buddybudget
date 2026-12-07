// Rappel de sauvegarde : décide s'il faut afficher le bandeau, d'après l'état de
// `buddybudget.device` et l'instant présent. Pur : ne lit ni n'écrit rien.

import { aChangeDepuisSauvegarde, type Appareil } from "./appareil";
import { jourLocal } from "./jour";

const SEPT_JOURS = 7 * 24 * 3_600_000;

/**
 * Visible si les données ont changé depuis la dernière Sauvegarde et que
 * celle-ci a plus de 7 jours ou n'a jamais eu lieu ; ou s'il est forcé (fin d'un
 * Voyage) ; sauf s'il a été fermé aujourd'hui (date locale).
 */
export function afficherRappel(appareil: Appareil, maintenant: Date): boolean {
  if (appareil.rappelFerme === jourLocal(maintenant)) return false;
  if (appareil.rappelForce) return true;
  if (!aChangeDepuisSauvegarde(appareil)) return false;
  if (!appareil.derniereSauvegarde) return true;
  return maintenant.getTime() - Date.parse(appareil.derniereSauvegarde) > SEPT_JOURS;
}
