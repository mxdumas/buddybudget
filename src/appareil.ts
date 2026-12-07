import { jourLocal } from "./jour";

// Données propres à l'appareil, sous `buddybudget.device` (ADR 0001) : hors des
// données de l'app, hors Sauvegarde, sans version.
//
// Ce ne sont pas les données du parent : une valeur illisible est simplement
// ignorée, et l'écriture n'est pas soumise au verrou de `storage`.
//
// `noterChangement` est appelé par `storage.enregistrer` (et `restaurer`), au point d'écriture des
// données ; la décision d'afficher le Rappel vit dans `rappel.ts`.

const KEY = "buddybudget.device";

export interface Appareil {
  /** Date de la dernière Sauvegarde réussie, ISO 8601. */
  derniereSauvegarde?: string;
  /**
   * Le marqueur « changé depuis » : date de la dernière écriture des données,
   * ISO 8601. Une Restauration compte comme un changement.
   */
  dernierChangement?: string;
  /** Rappel de sauvegarde fermé ce jour-là (date locale AAAA-MM-JJ) : caché jusqu'au lendemain. */
  rappelFerme?: string;
  /** Rappel forcé (fin d'un Voyage), même si la dernière Sauvegarde a moins de 7 jours ; levé par une Sauvegarde. */
  rappelForce?: true;
}

export function lireAppareil(): Appareil {
  const brut = lireBrut();
  const appareil: Appareil = { ...brut };
  if (!estDate(brut.derniereSauvegarde)) delete appareil.derniereSauvegarde;
  if (!estDate(brut.dernierChangement)) delete appareil.dernierChangement;
  if (!estJour(brut.rappelFerme)) delete appareil.rappelFerme;
  if (brut.rappelForce !== true) delete appareil.rappelForce;
  return appareil;
}

/** Les données ont-elles changé depuis la dernière Sauvegarde (ou sans Sauvegarde) ? */
export function aChangeDepuisSauvegarde(appareil: Appareil): boolean {
  if (!appareil.dernierChangement) return false;
  if (!appareil.derniereSauvegarde) return true;
  return Date.parse(appareil.dernierChangement) > Date.parse(appareil.derniereSauvegarde);
}

/** Une Sauvegarde réussie : note sa date et lève un Rappel forcé. */
export function noterSauvegarde(quand: Date): void {
  modifier({ derniereSauvegarde: quand.toISOString(), rappelForce: undefined });
}

export function noterChangement(quand: Date): void {
  modifier({ dernierChangement: quand.toISOString() });
}

/** Le ✕ du Rappel : le cache jusqu'au lendemain (date locale). */
export function fermerRappel(quand: Date): void {
  modifier({ rappelFerme: jourLocal(quand) });
}

/**
 * Le Rappel s'affiche tout de suite, même fermé plus tôt dans la journée ou
 * avec une Sauvegarde de moins de 7 jours, jusqu'à la prochaine Sauvegarde.
 * Pour la fin d'un Voyage (BUD.16).
 */
export function forcerRappel(): void {
  modifier({ rappelForce: true, rappelFerme: undefined });
}

/**
 * Fusionne les champs donnés avec ceux déjà enregistrés (y compris ceux qu'on
 * ne connaît pas). Un champ donné à `undefined` est retiré.
 */
function modifier(champs: Partial<Appareil>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...lireBrut(), ...champs }));
  } catch {
    // Stockage plein ou inaccessible : ces dates ne sont qu'une aide.
  }
}

const estJour = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);

const estDate = (x: unknown): x is string => typeof x === "string" && !Number.isNaN(Date.parse(x));

function lireBrut(): Record<string, unknown> {
  try {
    const valeur: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
      ? (valeur as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
