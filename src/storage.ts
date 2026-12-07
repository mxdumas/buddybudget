// Le stockage des données de l'app dans le localStorage (ADR 0001).
//
// - `buddybudget.data` : l'état courant (v2), réécrit en entier à chaque écriture.
// - `buddybudget.trip` : l'ancien format (v1). Lu tant que `buddybudget.data`
//   n'existe pas, puis plus jamais. Ce module ne l'écrit ni ne l'efface jamais.
//
// Ne jamais écrire par-dessus ce qu'on ne sait pas lire : l'écriture reste
// verrouillée tant qu'une lecture n'a pas réussi, et pendant le parcours de
// migration tant que le parent n'a pas choisi « Mettre à jour ».
//
// Plusieurs onglets (ou une PWA et un onglet) partagent le même stockage :
// concurrence optimiste. Le module retient le texte de `buddybudget.data` lu ou
// écrit en dernier, et refuse d'écrire (`ConflitEcriture`) si la valeur stockée a
// changé entre-temps : le lanceur relit alors au lieu d'écraser.
//
// Pour une future v3 : `mettreAJour` copiera d'abord l'ancienne valeur de
// `buddybudget.data` sous `buddybudget.data.v<N>` (seule la plus récente gardée).

import { noterChangement } from "./appareil";
import { lireTexte, VERSION_COURANTE, type EtatCourant, type ErreurLecture, type Lecture } from "./format";

const CLE_DONNEES = "buddybudget.data";
const CLE_V1 = "buddybudget.trip";

/** Erreur au chargement : celles de la lecture, ou un localStorage qu'on n'a pas pu consulter. */
export type ErreurChargement = ErreurLecture | { type: "stockage-inaccessible" };
export type Chargement =
  | (Extract<Lecture, { ok: true }> & {
      /** Données d'une version plus ancienne, non vides : ouvrir le parcours de migration. */
      parcours: boolean;
    })
  | { ok: false; erreur: ErreurChargement };

/**
 * - `ferme` : rien n'a été lu avec succès ; seule la Restauration écrit.
 * - `parcours` : données anciennes lues ; seuls « Mettre à jour » et la Restauration écrivent.
 * - `ouvert` : écriture libre.
 */
let verrou: "ferme" | "parcours" | "ouvert" = "ferme";
/** La clé dont la valeur a été lue au lancement. */
let cleLue = CLE_DONNEES;
/** Le texte de `buddybudget.data` lu ou écrit en dernier par cet onglet (`null` : clé absente). */
let connu: string | null = null;
/**
 * Pendant le parcours de migration depuis la v1 : le texte de `buddybudget.trip`
 * lu au chargement, celui que l'état migré reflète et que la Sauvegarde du
 * parcours contient. Un onglet resté sur l'ancienne app peut encore l'écrire.
 */
let brutV1Lu: string | null = null;

/** Quelles données ont changé ailleurs : `donnees` (`buddybudget.data`) ou `v1` (`buddybudget.trip`, pendant le parcours). */
export type Changement = "donnees" | "v1";

/** La valeur stockée a changé depuis la dernière lecture ou écriture de cet onglet : rien n'a été écrit. */
export class ConflitEcriture extends Error {
  constructor(readonly cle: Changement = "donnees") {
    super("Écriture refusée : les données ont changé ailleurs (autre onglet).");
    this.name = "ConflitEcriture";
  }
}

/**
 * Au lancement : lit `buddybudget.data` si elle existe, sinon `buddybudget.trip`
 * (v1). Une donnée d'une version plus ancienne n'est jamais écrite ici :
 * `parcours` dit au lanceur d'ouvrir le parcours de migration. Une donnée
 * ancienne vide (v1 absente ou `null`) n'en a pas besoin : rien à sauvegarder.
 */
export function charger(): Chargement {
  verrou = "ferme";
  cleLue = CLE_DONNEES;
  connu = null;
  brutV1Lu = null;
  let brut: string | null;
  try {
    brut = connu = localStorage.getItem(CLE_DONNEES);
    if (brut === null) {
      cleLue = CLE_V1;
      brut = brutV1Lu = localStorage.getItem(CLE_V1);
    }
  } catch {
    // On ne sait pas ce que contient le stockage : surtout ne rien écrire.
    return { ok: false, erreur: { type: "stockage-inaccessible" } };
  }
  const lecture = lireTexte(brut);
  if (!lecture.ok) return lecture;
  const parcours = lecture.version < VERSION_COURANTE && brut !== null && JSON.parse(brut) !== null;
  verrou = parcours ? "parcours" : "ouvert";
  return { ...lecture, parcours };
}

/**
 * « Mettre à jour », au bout du parcours de migration : écrit l'état migré
 * dans `buddybudget.data`. L'ancienne valeur reste en place (`buddybudget.trip`
 * n'est pas touchée). Pas de changement noté : ce sont les données qu'on vient
 * de sauvegarder, sous une autre forme. `texteSauvegarde` : le texte
 * réellement mis dans la Sauvegarde du parcours (`texteStocke` au moment de
 * construire le fichier). Rien n'est écrit (`ConflitEcriture`, il faut relire) :
 * - si `buddybudget.data` a changé depuis la lecture (`donnees` : un autre
 *   onglet a déjà mis à jour) ;
 * - si la Sauvegarde ne correspond pas aux données lues et stockées (`v1` :
 *   l'ancienne app a écrit entre-temps ; il faut refaire la Sauvegarde).
 */
export function mettreAJour(etat: EtatCourant, texteSauvegarde: string | null | undefined): void {
  if (verrou !== "parcours") throw new Error("Mise à jour refusée : aucun parcours de migration en cours.");
  const texte = texteRelisible(etat);
  verifierInchange();
  if (!sauvegardeAJour(texteSauvegarde)) throw new ConflitEcriture("v1");
  localStorage.setItem(CLE_DONNEES, texte);
  connu = texte;
  verrou = "ouvert";
}

/**
 * La Restauration d'une Sauvegarde, après la confirmation du parent : remplace
 * toutes les données par `etat`, déjà passé par `lire`, sans fusion. Lève le
 * verrou, puisque `etat` est lisible. Si le stockage était illisible, sa valeur
 * brute est d'abord copiée sous `<clé lue>.illisible` (seule la plus récente
 * est gardée) : on ne perd jamais ce qu'on n'a pas su lire.
 * Si une écriture échoue, l'erreur remonte et le verrou reste tel qu'il était.
 * Pas de vérification de concurrence : la Restauration remplace tout, par choix.
 */
export function restaurer(etat: EtatCourant): void {
  const avant = verrou;
  try {
    if (avant === "ferme") {
      const brut = localStorage.getItem(cleLue);
      if (brut !== null) localStorage.setItem(cleIllisible(), brut);
    }
    const texte = texteRelisible(etat);
    localStorage.setItem(CLE_DONNEES, texte);
    connu = texte;
    verrou = "ouvert";
  } catch (e) {
    verrou = avant;
    throw e;
  }
  // Toujours un changement, même vers une Sauvegarde vide.
  noterChangement(new Date());
}

/**
 * Les données ont-elles changé ailleurs depuis la dernière lecture ou écriture
 * de cet onglet ? `buddybudget.data` d'abord ; pendant le parcours depuis la v1,
 * aussi `buddybudget.trip`. (Pour relire au retour sur l'onglet ou à l'événement
 * `storage`.) `null` : rien n'a changé.
 */
export function aChangeAilleurs(): Changement | null {
  if (verrou === "ferme") return null;
  try {
    if (localStorage.getItem(CLE_DONNEES) !== connu) return "donnees";
    return v1AChange() ? "v1" : null;
  } catch {
    return null;
  }
}

/**
 * Pendant le parcours : la Sauvegarde faite (son texte) contient-elle
 * exactement les données lues au chargement, qui sont aussi celles encore
 * stockées ? Sinon « Mettre à jour » reste inactif et est refusé.
 */
export function sauvegardeAJour(texteSauvegarde: string | null | undefined): boolean {
  if (verrou !== "parcours" || texteSauvegarde === undefined) return false;
  const lu = cleLue === CLE_V1 ? brutV1Lu : connu;
  try {
    return texteSauvegarde === lu && localStorage.getItem(cleLue) === lu;
  } catch {
    return false;
  }
}

function v1AChange(): boolean {
  return verrou === "parcours" && cleLue === CLE_V1 && localStorage.getItem(CLE_V1) !== brutV1Lu;
}

/** Où la Restauration range une valeur illisible : à côté de la clé lue. */
export const cleIllisible = (): string => `${cleLue}.illisible`;

/**
 * La valeur stockée telle quelle, pour la Sauvegarde : celle de
 * `buddybudget.data`, sinon, pendant le parcours depuis la v1, le texte de
 * `buddybudget.trip` lu au chargement (celui que l'état migré reflète), sinon
 * `null`. Refusée tant que rien n'a été lu avec succès.
 */
export function donneesStockees(): unknown {
  const brut = texteStocke();
  return brut === null ? null : JSON.parse(brut);
}

/** Le texte brut que `donneesStockees` lit : à retenir pour savoir ce qu'une Sauvegarde contient. */
export function texteStocke(): string | null {
  if (verrou === "ferme") throw new Error("Sauvegarde refusée : les données stockées n'ont pas pu être lues.");
  return (
    localStorage.getItem(CLE_DONNEES) ??
    (verrou === "parcours" && cleLue === CLE_V1 ? brutV1Lu : localStorage.getItem(CLE_V1))
  );
}

/**
 * Écrit tout l'état dans `buddybudget.data`. Toute écriture du parent note le
 * marqueur « changé depuis » dans `buddybudget.device`, une fois l'écriture
 * réussie. Sauf `automatique` : la mise à jour du Taux faite par l'app seule,
 * qui n'est pas une saisie du parent. La Restauration note toujours un changement.
 */
export function enregistrer(etat: EtatCourant, origine: "parent" | "automatique" = "parent"): void {
  ecrire(etat);
  if (origine === "parent") noterChangement(new Date());
}

function ecrire(etat: EtatCourant): void {
  if (verrou !== "ouvert") throw new Error("Écriture refusée : les données stockées n'ont pas pu être lues ou attendent leur mise à jour.");
  const texte = texteRelisible(etat);
  verifierInchange();
  localStorage.setItem(CLE_DONNEES, texte);
  connu = texte;
}

/** Juste avant d'écrire : la valeur stockée est-elle toujours celle que cet onglet connaît ? */
function verifierInchange(): void {
  if (localStorage.getItem(CLE_DONNEES) !== connu) throw new ConflitEcriture();
}

/**
 * Le JSON à écrire, seulement s'il se relit comme un état courant : un défaut
 * de l'app ne doit jamais écrire ce que le prochain lancement refuserait.
 */
function texteRelisible(etat: EtatCourant): string {
  const texte = JSON.stringify(etat);
  const relu = lireTexte(texte);
  if (!relu.ok || relu.version !== VERSION_COURANTE) throw new Error("Écriture refusée : l'état ne se relirait pas.");
  return texte;
}
