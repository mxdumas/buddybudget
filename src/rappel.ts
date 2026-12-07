// Rappel de sauvegarde : décide s'il faut afficher le bandeau, d'après l'état de
// `buddybudget.device` et l'instant présent. Pur : ne lit ni n'écrit rien.

import { aChangeDepuisSauvegarde, type Appareil } from "./appareil";
import { jourLocal } from "./jour";

const SEPT_JOURS = 7 * 24 * 3_600_000;

/**
 * Visible si les données ont changé depuis la dernière Sauvegarde et que
 * celle-ci a plus de 7 jours ou n'a jamais eu lieu ; ou s'il est forcé (fin d'un
 * Voyage) ; sauf s'il a été fermé aujourd'hui (date locale).
 * Jamais quand il n'y a aucune donnée (`aDesDonnees` faux : ni Voyage, ni
 * archive, ni entrée, Solde de départ nul ; voir `courant.aDesDonnees`) : sauvegarder un état vide n'a pas de sens, et pourrait
 * remplacer la dernière bonne Sauvegarde du parent.
 */
export function afficherRappel(appareil: Appareil, maintenant: Date, aDesDonnees: boolean): boolean {
  if (!aDesDonnees) return false;
  if (fermeJusquaDemain(appareil.rappelFerme, maintenant)) return false;
  if (appareil.rappelForce) return true;
  const { derniereSauvegarde, dernierChangement } = appareil;
  if (!derniereSauvegarde) return aChangeDepuisSauvegarde(appareil);
  const age = maintenant.getTime() - Date.parse(derniereSauvegarde);
  // Une Sauvegarde datée dans le futur (horloge corrigée depuis) n'est pas fiable :
  // traitée comme ancienne, et tout changement noté compte, quelle que soit sa date.
  if (age < 0) return dernierChangement !== undefined;
  return aChangeDepuisSauvegarde(appareil) && age > SEPT_JOURS;
}

/**
 * Fermé aujourd'hui, ou « demain » : fermé sous un fuseau en avance (voyage
 * vers l'est), le Rappel ne doit pas revenir dès le retour au fuseau d'origine.
 */
function fermeJusquaDemain(rappelFerme: string | undefined, maintenant: Date): boolean {
  if (!rappelFerme) return false;
  const demain = new Date(maintenant);
  demain.setDate(demain.getDate() + 1);
  return rappelFerme === jourLocal(maintenant) || rappelFerme === jourLocal(demain);
}
