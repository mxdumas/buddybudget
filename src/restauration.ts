// Restauration d'une Sauvegarde : tout ce qui se décide avant de toucher aux
// données du téléphone. Module pur : il ne touche ni au localStorage ni au DOM.
//
// `preparerRestauration` lit le texte du fichier (enveloppe puis `lire`) et rend,
// soit l'état à écrire et son résumé, soit le refus et son message. Rien n'est
// écrit ici : l'écriture n'a lieu qu'après la confirmation du parent.
//
// Pour la v2 : `resumer` remplit aussi `budgetCourant` et `voyagesArchives`
// (le Voyage actif garde sa forme), et `lignesDuResume` les affiche déjà.

import { summarize, type Currency } from "./budget";
import { VERSION_COURANTE, type EtatCourant } from "./format";
import { lireSauvegarde, type ErreurSauvegarde } from "./sauvegarde";

export interface ResumeVoyage {
  /** Dates de départ et de retour, AAAA-MM-JJ. */
  debut: string;
  fin: string;
  /** Balance du Voyage, en devise locale. */
  balance: number;
  devise: Currency;
  entrees: number;
}

/** Ce qu'une Sauvegarde contient, à montrer avant de remplacer les données. */
export interface Resume {
  /** Date du fichier, ISO 8601. */
  savedAt: string;
  /** Version des données du fichier, avant migration. */
  version: number;
  /** Le fichier vient d'une version plus ancienne : il sera mis au format courant. */
  miseAJour: boolean;
  /** v2 : Balance du Budget courant, en CAD. */
  budgetCourant?: { balance: number };
  voyageActif: ResumeVoyage | null;
  /** v2 : nombre de Voyages archivés. */
  voyagesArchives?: number;
}

export type Preparation =
  | { ok: true; etat: EtatCourant; resume: Resume }
  | { ok: false; erreur: ErreurSauvegarde; message: string };

export function preparerRestauration(texte: string): Preparation {
  const lecture = lireSauvegarde(texte);
  if (!lecture.ok) return { ok: false, erreur: lecture.erreur, message: messageDeRefus(lecture.erreur) };
  return { ok: true, etat: lecture.etat, resume: resumer(lecture.etat, lecture.savedAt, lecture.version) };
}

export function resumer(etat: EtatCourant, savedAt: string, version: number): Resume {
  return {
    savedAt,
    version,
    miseAJour: version < VERSION_COURANTE,
    voyageActif: etat && {
      debut: etat.start,
      fin: etat.end,
      // La Balance ne dépend pas du jour : n'importe quelle date convient.
      balance: summarize(etat, etat.start).balanceLocal,
      devise: etat.local,
      entrees: etat.entries.length,
    },
  };
}

export function messageDeRefus(erreur: ErreurSauvegarde): string {
  switch (erreur.type) {
    case "etranger":
      return "Ce fichier n'est pas une Sauvegarde de BuddyBudget.";
    case "illisible":
      return "Cette Sauvegarde est abîmée : ses données sont illisibles.";
    case "version-inconnue":
      return "Cette Sauvegarde est dans un format inconnu.";
    case "version-trop-recente":
      return "Cette Sauvegarde vient d'une version plus récente de l'app. Mettez l'app à jour.";
  }
}

/** Le résumé en lignes de texte, la date du fichier en tête. */
export function lignesDuResume(resume: Resume): string[] {
  const lignes = [`Sauvegarde du ${dateHeure(resume.savedAt)}`];
  if (resume.budgetCourant) lignes.push(`Budget courant : ${argent(resume.budgetCourant.balance, "CAD")}`);
  const v = resume.voyageActif;
  if (v) {
    lignes.push(
      `Voyage du ${jour(v.debut, v.debut.slice(0, 4) !== v.fin.slice(0, 4))} au ${jour(v.fin, true)}`,
      `Balance : ${argent(v.balance, v.devise)}`,
      v.entrees === 0 ? "Aucune entrée" : `${v.entrees} entrée${v.entrees > 1 ? "s" : ""}`,
    );
  } else {
    lignes.push("Aucun voyage");
  }
  if (resume.voyagesArchives !== undefined) {
    const n = resume.voyagesArchives;
    lignes.push(n === 0 ? "Aucun voyage archivé" : `${n} voyage${n > 1 ? "s" : ""} archivé${n > 1 ? "s" : ""}`);
  }
  if (resume.miseAJour) lignes.push("Ce fichier vient d'une version plus ancienne : il sera mis à jour au format actuel.");
  return lignes;
}

const argent = (n: number, devise: Currency) =>
  new Intl.NumberFormat("fr-CA", { style: "currency", currency: devise }).format(n);

const jour = (ymd: string, avecAnnee: boolean) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("fr-CA", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    ...(avecAnnee ? { year: "numeric" } : {}),
  });

const dateHeure = (iso: string) =>
  new Date(iso).toLocaleString("fr-CA", { dateStyle: "long", timeStyle: "short" });
