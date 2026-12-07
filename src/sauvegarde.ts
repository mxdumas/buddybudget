// La Sauvegarde : une enveloppe fixe autour de l'état stocké (ADR 0001).
// Module pur : il ne touche ni au localStorage, ni au DOM, ni à l'horloge.
//
// L'enveloppe ne change jamais quand le format des données change : la version
// se lit dans `data`, par le même `lire` qu'au lancement.

import { lire, type ErreurLecture, type Lecture } from "./format";

export const APP = "buddybudget";

export interface Sauvegarde {
  app: typeof APP;
  /** Date de la Sauvegarde, ISO 8601. */
  savedAt: string;
  /** L'état stocké tel quel : pour la v1, l'ancien Voyage ou `null`. */
  data: unknown;
}

export type ErreurSauvegarde = { type: "etranger" } | ErreurLecture;

export type LectureSauvegarde =
  | ({ savedAt: string } & Extract<Lecture, { ok: true }>)
  | { ok: false; erreur: ErreurSauvegarde };

export function envelopper(data: unknown, maintenant: Date): Sauvegarde {
  return { app: APP, savedAt: maintenant.toISOString(), data };
}

export function serialiser(sauvegarde: Sauvegarde): string {
  return JSON.stringify(sauvegarde, null, 2);
}

/** `buddybudget-AAAA-MM-JJ.json`, à la date locale. */
export function nomDeFichier(maintenant: Date): string {
  const a = maintenant.getFullYear();
  const m = String(maintenant.getMonth() + 1).padStart(2, "0");
  const j = String(maintenant.getDate()).padStart(2, "0");
  return `${APP}-${a}-${m}-${j}.json`;
}

/**
 * Lit le texte d'un fichier de Sauvegarde : refuse tout ce qui n'est pas une
 * enveloppe de l'app, puis lit `data` jusqu'à la version courante.
 */
export function lireSauvegarde(texte: string): LectureSauvegarde {
  let enveloppe: unknown;
  try {
    enveloppe = JSON.parse(texte);
  } catch {
    return { ok: false, erreur: { type: "etranger" } };
  }
  if (!estEnveloppe(enveloppe)) return { ok: false, erreur: { type: "etranger" } };
  const lecture = lire(enveloppe.data);
  return lecture.ok ? { ...lecture, savedAt: enveloppe.savedAt } : lecture;
}

function estEnveloppe(x: unknown): x is Sauvegarde {
  return (
    typeof x === "object" &&
    x !== null &&
    !Array.isArray(x) &&
    (x as Record<string, unknown>).app === APP &&
    typeof (x as Record<string, unknown>).savedAt === "string" &&
    "data" in x
  );
}
