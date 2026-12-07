// Lecture sûre des données stockées : le point d'entrée unique de l'ADR 0001.
// Module pur : il ne touche ni au localStorage ni au DOM.
//
// `lire` détecte la version de la donnée, la valide, puis la fait passer par la
// chaîne de migrations vN → vN+1 jusqu'à la version courante. Une migration peut
// échouer (la v1 → v2 refusera un Voyage non CAD) : la lecture s'arrête alors au
// premier échec. Le succès rend la version source, pour que le lanceur décide du
// parcours (une donnée plus ancienne n'est jamais migrée en silence au lancement).
//
// Pour ajouter la v2 : écrire son valideur, la migration 1 → 2, monter
// VERSION_COURANTE et le type EtatCourant. `lire` ne change pas.

import { CURRENCIES, type Trip } from "./budget";

/** Version 1 : l'ancien format, un seul Voyage (ou aucun), sans champ `version`. */
export type EtatV1 = Trip | null;

export type EtatCourant = EtatV1;
export const VERSION_COURANTE = 1;

export type ErreurLecture =
  | { type: "illisible" }
  | { type: "version-inconnue" }
  | { type: "version-trop-recente"; version: number };

export type Lecture =
  | { ok: true; /** Version de la donnée lue, avant migration. */ version: number; etat: EtatCourant }
  | { ok: false; erreur: ErreurLecture };

/** Résultat d'une étape de migration : l'état de la version suivante, ou une erreur. */
type Migration = (etat: unknown) => { ok: true; etat: unknown } | { ok: false; erreur: ErreurLecture };

/** Valideur de chaque version connue : la donnée a-t-elle la forme de cette version ? */
const valideurs: Record<number, (donnee: unknown) => boolean> = {
  1: estEtatV1,
};

/** Migration de la version n vers n + 1, rangée sous n. Aucune n'est jamais retirée. */
const migrations: Record<number, Migration> = {};

/**
 * Lit une donnée déjà parsée (contenu d'une clé, ou `data` d'une Sauvegarde)
 * et la mène jusqu'à la version courante.
 */
export function lire(donnee: unknown): Lecture {
  const version = versionDe(donnee);
  if (version === undefined) return echec({ type: "version-inconnue" });
  if (version > VERSION_COURANTE) return echec({ type: "version-trop-recente", version });

  const valide = valideurs[version];
  if (!valide) return echec({ type: "version-inconnue" });
  if (!valide(donnee)) return echec({ type: "illisible" });

  let etat = donnee;
  for (let v = version; v < VERSION_COURANTE; v++) {
    const etape = migrations[v](etat);
    if (!etape.ok) return echec(etape.erreur);
    etat = etape.etat;
  }
  return { ok: true, version, etat: etat as EtatCourant };
}

/** Lit la valeur brute d'une clé du localStorage : `null` quand la clé est absente. */
export function lireTexte(texte: string | null): Lecture {
  if (texte === null) return lire(null);
  let donnee: unknown;
  try {
    donnee = JSON.parse(texte);
  } catch {
    return echec({ type: "illisible" });
  }
  return lire(donnee);
}

// ---------- détection de version ----------

/**
 * La v1 n'a pas de champ `version` (et `null` veut dire « aucun Voyage »).
 * Ailleurs, la version doit être un entier ≥ 2 ; sinon elle est inconnue (`undefined`).
 * Un champ `version: 1` est aussi inconnu : la v1 ne le porte jamais.
 */
function versionDe(donnee: unknown): number | undefined {
  if (!estObjet(donnee) || !("version" in donnee)) return 1;
  const v = donnee.version;
  return typeof v === "number" && Number.isInteger(v) && v >= 2 ? v : undefined;
}

// ---------- forme de la v1 ----------

function estEtatV1(donnee: unknown): boolean {
  return donnee === null || estVoyageV1(donnee);
}

function estVoyageV1(d: unknown): boolean {
  return (
    estObjet(d) &&
    typeof d.start === "string" &&
    typeof d.end === "string" &&
    estNombre(d.initialBudget) &&
    estDevise(d.local) &&
    estDevise(d.foreign) &&
    estObjet(d.rate) &&
    estNombre(d.rate.value) &&
    typeof d.rate.fetchedAt === "string" &&
    typeof d.rate.manual === "boolean" &&
    Array.isArray(d.entries) &&
    d.entries.every(estEntreeV1)
  );
}

function estEntreeV1(e: unknown): boolean {
  return (
    estObjet(e) &&
    typeof e.id === "string" &&
    (e.kind === "purchase" || e.kind === "topup") &&
    estNombre(e.amount) &&
    estDevise(e.currency) &&
    estNombre(e.rate) &&
    typeof e.note === "string" &&
    typeof e.date === "string"
  );
}

// ---------- utilitaires ----------

const echec = (erreur: ErreurLecture): Lecture => ({ ok: false, erreur });

const estObjet = (x: unknown): x is Record<string, any> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

const estNombre = (x: unknown): x is number => typeof x === "number";

const estDevise = (x: unknown) => (CURRENCIES as readonly unknown[]).includes(x);
