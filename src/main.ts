import "./style.css";
import { esc } from "./html";
import { rafraichirTaux } from "./rates";
import { fermerRappel, forcerRappel, lireAppareil, noterSauvegarde } from "./appareil";
import { afficherRappel } from "./rappel";
import { assurerStockagePersistant, etatStockagePersistant, type EtatPersistance } from "./persistance";
import { fichierDeSauvegarde } from "./sauvegarde";
import { type Issue } from "./partage";
import { lignesDuResume, preparerRestauration, type Preparation } from "./restauration";
import { sauvegarder } from "./sauvegarder";
import { brancherSauverAvant, htmlSauverAvant } from "./sauver-avant";
import {
  aChangeAilleurs,
  charger,
  ConflitEcriture,
  cleIllisible,
  sauvegardeAJour,
  texteStocke,
  enregistrer,
  mettreAJour,
  restaurer,
  type Changement,
  type Chargement,
  type ErreurChargement,
} from "./storage";
import { etatVide, VERSION_COURANTE, type EtatV2 } from "./format";
import { aDesDonnees, type Transfert } from "./courant";
import { type Operation } from "./operations";
import { renderArchives } from "./ecran-archives";
import { renderBudget } from "./ecran-budget";
import { renderVoyage } from "./ecran-voyage";

const app = document.querySelector<HTMLElement>("#app")!;
const dialog = document.querySelector<HTMLDialogElement>("#dialog")!;

/** L'état en mémoire. Pendant le parcours de migration : l'état déjà migré, pas encore écrit. */
let etat: EtatV2 = etatVide();
let online = navigator.onLine;

/**
 * Ce que montre l'app : l'écran d'erreur de lecture (rien ne s'écrit), le
 * parcours de migration (rien ne s'écrit avant « Mettre à jour »), ou l'app.
 */
type Mode = { type: "erreur"; erreur: ErreurChargement } | { type: "parcours"; version: number } | { type: "app" };
let mode: Mode = { type: "app" };
/** Un message court, affiché au prochain rendu puis oublié. */
let avis: string | null = null;
const MESSAGE_CONFLIT = "Les données ont changé dans un autre onglet : rechargées.";
const MESSAGE_V1 = "Les données ont changé depuis la Sauvegarde : refaites-la avant de mettre à jour.";

type Onglet = "budget" | "voyage" | "archives";
let onglet: Onglet = "budget";
/** Onglet Archives : la fiche ouverte (id du Voyage archivé), ou `null` pour la liste. Jamais stocké. */
let ficheArchive: string | null = null;
/** L'écran ⚙ se superpose aux onglets jusqu'au retour. */
let ecran: "onglets" | "sauvegarde" = "onglets";
let sauvegardeEnCours = false;
/** Parcours de migration : une Sauvegarde des données actuelles a réussi pendant ce parcours. */
let texteSauvegardeDuParcours: string | null | undefined;

// ---------- écriture ----------

/** `automatique` : écriture faite par l'app seule (Taux récupéré en fond), qui ne compte pas comme un changement. */
function persister(origine: "parent" | "automatique" = "parent") {
  if (ecrireEtat(origine)) render();
}

/** Écrit `etat` ; en cas d'échec, relit le stockage (et redessine) et rend faux. */
function ecrireEtat(origine: "parent" | "automatique"): boolean {
  try {
    enregistrer(etat, origine);
    return true;
  } catch (e) {
    // Jamais écraser : on relit ce qui est stocké, et la modification refusée est oubliée.
    if (e instanceof ConflitEcriture) recharger(MESSAGE_CONFLIT);
    else {
      if (origine === "parent") alert("L'enregistrement a échoué : la dernière modification n'est pas gardée.");
      recharger();
    }
    return false;
  }
}

/**
 * Calcule le nouvel état ; une saisie refusée lève une erreur, qui remonte à
 * l'écran, et rien n'est écrit (le dialogue reste ouvert). Sinon, le dialogue
 * ouvert se ferme, le nouvel état remplace l'ancien, puis s'écrit. Rend vrai
 * si l'écriture a réussi.
 */
function calculerEtEcrire(operation: Operation): boolean {
  const nouvel = operation(etat);
  if (dialog.open) dialog.close();
  etat = nouvel;
  return ecrireEtat("parent");
}

/** Rend vrai si l'écriture a réussi (sinon le stockage a été relu). */
function appliquerOperation(operation: Operation): boolean {
  const ok = calculerEtEcrire(operation);
  if (ok) render();
  return ok;
}

/**
 * Fin d'un Voyage (`terminerVoyage`) ou suppression du Voyage actif
 * (`supprimerVoyage`) : écriture, puis, seulement si elle a réussi, retour à
 * l'onglet Budget. La fin force aussi le Rappel de sauvegarde ; la
 * suppression, elle, compte comme tout changement.
 */
function quitterLeVoyage(operation: Operation, rappel: boolean) {
  if (!calculerEtEcrire(operation)) return;
  if (rappel) forcerRappel();
  onglet = "budget";
  render();
  window.scrollTo(0, 0);
}

function appliquer(c: Chargement) {
  if (!c.ok) {
    mode = { type: "erreur", erreur: c.erreur };
    return;
  }
  etat = c.etat;
  mode = c.parcours ? { type: "parcours", version: c.version } : { type: "app" };
}

/** Relit le stockage et redessine ; un dialogue ouvert (sur l'ancien état) est fermé. */
function recharger(message?: string) {
  if (dialog.open) dialog.close();
  appliquer(charger());
  avis = message ?? null;
  render();
}

/** Au retour sur l'onglet ou à l'événement `storage` : relire si un autre onglet a écrit. */
function verifierAilleurs() {
  const quoi = aChangeAilleurs();
  if (quoi) surChangement(quoi);
}

/**
 * `v1` : pendant le parcours, l'ancienne app a écrit dans `buddybudget.trip`.
 * La Sauvegarde déjà faite ne contient pas ce changement : retour au début du
 * parcours, avec une nouvelle Sauvegarde exigée.
 */
function surChangement(quoi: Changement) {
  if (quoi === "v1") {
    texteSauvegardeDuParcours = undefined;
    return recharger(MESSAGE_V1);
  }
  recharger(MESSAGE_CONFLIT);
}

// ---------- taux ----------

async function refreshRate() {
  if (mode.type !== "app") return; // rien ne s'écrit hors de l'app normale
  try {
    // Appliqué au dernier état : ce que le parent a enregistré pendant l'attente
    // reste. Garde contre une Restauration pendant l'attente : `perime` ne touche à rien.
    const nouvel = await rafraichirTaux(() => etat);
    if (typeof nouvel === "string" || mode.type !== "app") return;
    etat = nouvel;
    online = true;
    persister("automatique");
  } catch {
    online = false;
    render();
  }
}

// ---------- onglets ----------

const boutonSauvegarde = `<button class="icone" id="ouvrir-sauvegarde" aria-label="Sauvegarde" title="Sauvegarde">⚙</button>`;

const ONGLETS: [Onglet, string][] = [
  ["budget", "Budget"],
  ["voyage", "Voyage"],
  ["archives", "Archives"],
];

function renderOnglets() {
  app.innerHTML = `
    <header class="top"><h1>BuddyBudget</h1>${boutonSauvegarde}</header>
    <div id="contenu" class="stack"></div>
    <nav class="onglets" aria-label="Onglets">
      ${ONGLETS.map(
        ([id, nom]) => `
        <button class="onglet ${id === onglet ? "actif" : ""}" data-onglet="${esc(id)}" ${id === onglet ? 'aria-current="page"' : ""}>
          ${esc(nom)}${id === "voyage" && etat.trip ? `<span class="point" aria-label="(voyage actif)"></span>` : ""}
        </button>`,
      ).join("")}
    </nav>`;

  app.querySelector("#ouvrir-sauvegarde")!.addEventListener("click", () => {
    ecran = "sauvegarde";
    render();
  });
  app.querySelectorAll<HTMLButtonElement>(".onglet").forEach((b) =>
    b.addEventListener("click", () => {
      onglet = b.dataset.onglet as Onglet;
      ficheArchive = null; // toucher un onglet ramène à sa vue de départ
      render();
      window.scrollTo(0, 0);
    }),
  );

  const zone = app.querySelector<HTMLElement>("#contenu")!;
  if (onglet === "budget")
    renderBudget({
      zone,
      dialog,
      etat,
      appliquer: appliquerOperation,
      ouvrirVoyage,
    });
  else if (onglet === "archives") {
    // Fiche périmée (Restauration, autre onglet) : son Voyage n'existe plus, retour à la liste.
    if (ficheArchive !== null && !etat.archived.some((a) => a.id === ficheArchive)) ficheArchive = null;
    renderArchives({ zone, archives: etat.archived, fiche: ficheArchive, ouvrir: ouvrirFicheArchive });
  } else
    renderVoyage({
      zone,
      dialog,
      etat,
      online,
      appliquer: appliquerOperation,
      redessiner: render,
      terminer: (operation) => quitterLeVoyage(operation, true),
      supprimer: (operation) => quitterLeVoyage(operation, false),
      sauvegarder: sauvegarderDansUnDialogue,
      sauvegardeEnCours: () => sauvegardeEnCours,
    });
}

/**
 * « Ouvrir le voyage » d'un Transfert : l'onglet Voyage s'il est actif, la
 * fiche du Voyage archivé sinon.
 */
function ouvrirVoyage(t: Transfert) {
  if (!t.archive && etat.trip?.id === t.voyageId) {
    onglet = "voyage";
    ficheArchive = null;
  } else {
    onglet = "archives";
    ficheArchive = t.voyageId;
  }
  render();
  window.scrollTo(0, 0);
}

/** Ouvre la fiche d'un Voyage archivé, ou revient à la liste (`null`). N'écrit rien. */
function ouvrirFicheArchive(id: string | null) {
  ficheArchive = id;
  render();
  window.scrollTo(0, 0);
}

// ---------- écran Sauvegarde (⚙) ----------

const lignePersistance = (e: EtatPersistance) =>
  `Stockage persistant : ${e === undefined ? "inconnu sur ce navigateur" : e ? "accordé" : "non accordé"}`;

const dateDerniereSauvegarde = () => {
  const { derniereSauvegarde } = lireAppareil();
  return derniereSauvegarde
    ? esc(new Date(derniereSauvegarde).toLocaleString("fr-CA", { dateStyle: "long", timeStyle: "short" }))
    : "jamais";
};

function renderSauvegarde() {
  app.innerHTML = `
    <header class="top"><button class="lien" id="retour">‹ Retour</button></header>
    <section class="card stack">
      <h2>Sauvegarde</h2>
      <p>Un fichier avec toutes les données de l'app, à ranger hors du téléphone (Drive, courriel…).</p>
      <button class="primary" id="sauvegarder" ${sauvegardeEnCours ? "disabled" : ""}>Sauvegarder</button>
      <p class="hint">Dernière sauvegarde : ${dateDerniereSauvegarde()}</p>
    </section>
    <section class="card stack">
      <h2>Restaurer</h2>
      <p>Remplace toutes les données de l'app par celles d'un fichier de Sauvegarde.</p>
      <button id="restaurer-bouton">Restaurer…</button>
    </section>
    <p class="hint" id="persistance">Stockage persistant : …</p>`;

  app.querySelector("#retour")!.addEventListener("click", () => {
    ecran = "onglets";
    render();
  });
  app.querySelector("#sauvegarder")!.addEventListener("click", surSauvegarder);
  app.querySelector("#restaurer-bouton")!.addEventListener("click", () => choisirSauvegarde());
  // Attendre la demande du lancement, pour ne pas afficher un état qu'elle va changer.
  demandePersistance.then(etatStockagePersistant).then((e) => {
    const ligne = app.querySelector("#persistance");
    if (ligne) ligne.textContent = lignePersistance(e);
  });
}

/**
 * Le geste Sauvegarder, de l'écran ⚙, du parcours de migration et de la
 * confirmation de Restauration. L'enveloppe porte la valeur stockée telle
 * quelle (la v1 brute pendant le parcours). À appeler directement dans le
 * geste du parent : tout se prépare sans attendre, car le partage exige le
 * geste encore frais. `undefined` : rien n'a été envoyé. `texte` : le texte
 * stocké mis dans le fichier, capturé au moment de le construire.
 */
async function faireSauvegarde(): Promise<{ issue: Issue; texte: string | null } | undefined> {
  if (sauvegardeEnCours) return undefined;
  const maintenant = new Date();
  let fichier: File;
  let texte: string | null;
  try {
    texte = texteStocke();
    fichier = fichierDeSauvegarde(texte === null ? null : JSON.parse(texte), maintenant);
  } catch {
    alert("Impossible de lire les données à sauvegarder.");
    return undefined;
  }
  sauvegardeEnCours = true;
  try {
    return { issue: await sauvegarder(fichier, maintenant, noterSauvegarde), texte };
  } finally {
    sauvegardeEnCours = false;
  }
}

/** « Sauvegarder d'abord », dans une confirmation : l'issue seulement. */
const sauvegarderDansUnDialogue = async (): Promise<Issue | undefined> => (await faireSauvegarde())?.issue;

async function surSauvegarder() {
  const promesse = faireSauvegarde();
  app.querySelector<HTMLButtonElement>("#sauvegarder")!.disabled = sauvegardeEnCours;
  await promesse;
  render();
}

// ---------- parcours de migration ----------

/**
 * « Mise à jour des données », à la place des onglets, quand le lancement a lu
 * des données d'une version plus ancienne. Rien n'est écrit avant « Mettre à
 * jour », qui reste inactif tant qu'une Sauvegarde n'a pas réussi pendant ce parcours.
 */
function renderParcours(version: number) {
  const nomVoyage = etat.trip ? `« ${esc(etat.trip.name)} »` : "le Voyage actif";
  // La Sauvegarde compte si son texte est celui des données lues, toujours stockées.
  const sauvegardeFaite = sauvegardeAJour(texteSauvegardeDuParcours);
  app.innerHTML = `
    <header class="top"><h1>BuddyBudget</h1></header>
    <section class="card stack parcours">
      <h2>Mise à jour des données</h2>
      <p class="hint">Format ${esc(version)} → format ${esc(VERSION_COURANTE)}</p>
      <p>Cette version ajoute le Budget courant, à côté des Voyages, et garde les Voyages terminés dans les Archives.
        Votre voyage actuel devient ${nomVoyage}, avec toutes ses entrées : rien n'est perdu.</p>
      <ol class="etapes">
        <li class="stack serre">
          <strong>Sauvegarder d'abord</strong>
          <span class="hint">Obligatoire : un fichier des données actuelles, à ranger hors du téléphone.</span>
          <button class="primary" id="parcours-sauvegarder" ${sauvegardeEnCours || sauvegardeFaite ? "disabled" : ""}>Sauvegarder</button>
          <span class="hint" id="parcours-etat">${sauvegardeFaite ? "Sauvegarde faite." : ""}</span>
        </li>
        <li class="stack serre">
          <strong>Mettre à jour</strong>
          <button class="primary" id="mettre-a-jour" ${sauvegardeFaite && !sauvegardeEnCours ? "" : "disabled"}>Mettre à jour</button>
        </li>
      </ol>
    </section>
    <section class="card stack">
      <p>Vous pouvez aussi remplacer ces données par celles d'un fichier de Sauvegarde.</p>
      <button id="restaurer-bouton">Restaurer…</button>
    </section>`;

  app.querySelector("#parcours-sauvegarder")!.addEventListener("click", async () => {
    // Données changées ailleurs (événement manqué) : relire d'abord, ne pas sauvegarder un autre état.
    const quoi = aChangeAilleurs();
    if (quoi) return surChangement(quoi);
    const promesse = faireSauvegarde();
    app.querySelector<HTMLButtonElement>("#parcours-sauvegarder")!.disabled = sauvegardeEnCours;
    const resultat = await promesse;
    const issue = resultat?.issue;
    // Une annulation (feuille de partage fermée) ne compte pas. Le texte retenu
    // est celui du fichier : si la v1 a changé pendant le partage, il ne
    // correspond plus et « Mettre à jour » reste inactif.
    if (issue === "partage" || issue === "telecharge") texteSauvegardeDuParcours = resultat!.texte;
    render();
    const ligne = app.querySelector("#parcours-etat");
    if (issue === "annule" && ligne) ligne.textContent = "Sauvegarde annulée : rien n'a été envoyé.";
  });
  app.querySelector("#mettre-a-jour")!.addEventListener("click", () => {
    try {
      mettreAJour(etat, texteSauvegardeDuParcours);
    } catch (e) {
      // Un autre onglet a déjà mis à jour : on passe à ses données, sans les écraser.
      // Ou l'ancienne app a changé la v1 : il faut refaire la Sauvegarde.
      if (e instanceof ConflitEcriture) return surChangement(e.cle);
      alert("La mise à jour a échoué : rien n'a été changé.");
      return;
    }
    mode = { type: "app" };
    onglet = "budget";
    render();
    refreshRate();
  });
  app.querySelector("#restaurer-bouton")!.addEventListener("click", () => choisirSauvegarde());
}

// ---------- Restauration ----------

/** Un seul sélecteur, sans filtre d'extension : une Sauvegarde se reconnaît à son contenu (.txt comme .json). */
const selecteur = Object.assign(document.createElement("input"), { type: "file", hidden: true });
document.body.append(selecteur);
let surFichierChoisi: (fichier: File) => void = () => {};
selecteur.addEventListener("change", () => {
  const fichier = selecteur.files?.[0];
  selecteur.value = ""; // pour pouvoir rechoisir le même fichier
  if (fichier) surFichierChoisi(fichier);
});

/** Une Sauvegarde fait quelques Ko ; au-delà, ce n'en est pas une. */
const TAILLE_MAX = 5_000_000;

/**
 * Ouvre le sélecteur de fichier, puis montre le résumé ou le refus.
 * Rien ne touche aux données du téléphone avant la confirmation.
 * `depuisErreur` : l'erreur de lecture, si on vient de son écran, où l'on ne peut pas sauvegarder.
 */
function choisirSauvegarde(depuisErreur?: ErreurChargement["type"]) {
  surFichierChoisi = async (fichier) => {
    let texte = "";
    try {
      if (fichier.size <= TAILLE_MAX) texte = await fichier.text();
    } catch {
      ouvrirRefus("Impossible de lire ce fichier.");
      return;
    }
    const preparation = preparerRestauration(texte);
    if (preparation.ok) ouvrirConfirmation(preparation, depuisErreur);
    else ouvrirRefus(preparation.message);
  };
  selecteur.click();
}

function ouvrirRefus(message: string) {
  dialog.innerHTML = `
    <div class="stack">
      <h2>Restauration impossible</h2>
      <p>${esc(message)}</p>
      <p class="hint">Rien n'a été changé.</p>
      <div class="actions"><button class="primary" id="ok">OK</button></div>
    </div>`;
  dialog.querySelector("#ok")!.addEventListener("click", () => dialog.close());
  dialog.showModal();
}

function ouvrirConfirmation(preparation: Extract<Preparation, { ok: true }>, depuisErreur?: ErreurChargement["type"]) {
  const { etat: nouveau, resume } = preparation;
  const [date, ...contenu] = lignesDuResume(resume);
  const copie = cleIllisible();
  const avertissements = [
    "Toutes les données de l'app seront remplacées par celles de ce fichier, sans fusion.",
    depuisErreur === "version-trop-recente"
      ? `Les données de ce téléphone viennent d'une version plus récente de l'app : la bonne voie est de mettre l'app à jour d'abord. Restaurer remplacera ces données plus récentes (l'app en garde une copie sur le téléphone, sous ${copie}).`
      : depuisErreur
        ? `Les données illisibles de ce téléphone seront remplacées (l'app en garde une copie sur le téléphone, sous ${copie}).`
        : "",
    !depuisErreur && !aDesDonnees(nouveau) && aDesDonnees(etat)
      ? "Le fichier ne contient aucune donnée : les données actuelles seront effacées."
      : "",
  ].filter(Boolean);

  dialog.innerHTML = `
    <div class="stack">
      <h2>Restaurer cette Sauvegarde ?</h2>
      <div class="resume">
        <strong>${esc(date)}</strong>
        <ul>${contenu.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
      </div>
      ${avertissements.map((a) => `<p class="avertissement">${esc(a)}</p>`).join("")}
      ${depuisErreur ? "" : htmlSauverAvant("Facultatif : une Sauvegarde des données actuelles.")}
      <div class="actions">
        <button id="annuler">Annuler</button>
        <button class="primary danger-plein" id="confirmer">Restaurer</button>
      </div>
    </div>`;

  const confirmer = dialog.querySelector<HTMLButtonElement>("#confirmer")!;
  dialog.querySelector("#annuler")!.addEventListener("click", () => dialog.close());
  brancherSauverAvant(dialog, confirmer, sauvegarderDansUnDialogue, () => sauvegardeEnCours);
  confirmer.addEventListener("click", () => {
    try {
      restaurer(nouveau);
    } catch {
      dialog.close();
      ouvrirRefus("L'écriture a échoué : la Restauration n'a pas eu lieu.");
      return;
    }
    etat = nouveau; // `restaurer` a noté le changement
    mode = { type: "app" };
    ecran = "onglets";
    dialog.close();
    render();
    refreshRate();
  });
  dialog.showModal();
}

// ---------- écran d'erreur de lecture ----------

const MESSAGES_ERREUR: Record<ErreurChargement["type"], string> = {
  illisible: "Les données enregistrées sur ce téléphone sont illisibles.",
  "devise-locale":
    "Les données enregistrées sur ce téléphone ont une devise locale autre que CAD : l'app ne sait pas les reprendre.",
  "version-inconnue": "Les données enregistrées sur ce téléphone sont dans un format inconnu.",
  "version-trop-recente":
    "Les données enregistrées sur ce téléphone viennent d'une version plus récente de l'app. Mettez l'app à jour.",
  "stockage-inaccessible":
    "L'app n'a pas pu consulter le stockage de ce téléphone : impossible de savoir si des données y sont.",
};

function renderErreur(erreur: ErreurChargement) {
  app.innerHTML = `
    <header class="top"><h1>BuddyBudget</h1></header>
    <section class="card stack erreur">
      <h2>Lecture impossible</h2>
      <p>${MESSAGES_ERREUR[erreur.type]}</p>
      <p>${
        erreur.type === "stockage-inaccessible"
          ? "L'app n'a rien écrit. Fermez-la complètement puis rouvrez-la."
          : "L'app n'y a pas touché : elles sont toujours là, telles quelles."
      } N'effacez pas les données de l'app et ne la désinstallez pas.</p>
      <div id="restaurer"></div>
    </section>`;
  // Restaurer suppose de pouvoir écrire : inutile si le stockage est inaccessible.
  if (erreur.type === "stockage-inaccessible") return;
  const zone = app.querySelector("#restaurer")!;
  zone.innerHTML = `
    <div class="stack">
      <p>Vous pouvez aussi remplacer ces données par celles d'un fichier de Sauvegarde.</p>
      <button class="primary" id="restaurer-bouton">Restaurer…</button>
    </div>`;
  zone.querySelector("#restaurer-bouton")!.addEventListener("click", () => choisirSauvegarde(erreur.type));
}

// ---------- rendu ----------

function render() {
  if (mode.type === "erreur") renderErreur(mode.erreur);
  else if (mode.type === "parcours") renderParcours(mode.version);
  else if (ecran === "sauvegarde") renderSauvegarde();
  else {
    renderOnglets();
    afficherBandeauRappel();
  }
  if (avis) {
    const p = document.createElement("p");
    p.className = "avis";
    p.setAttribute("role", "status");
    p.textContent = avis;
    app.prepend(p);
    avis = null;
  }
}

// ---------- Rappel de sauvegarde ----------

/**
 * Le bandeau en haut des trois onglets (pas sur l'écran ⚙, où l'on sauvegarde,
 * ni sur l'écran d'erreur ou le parcours de migration). Il mène à l'écran ⚙ ;
 * ✕ le cache jusqu'au lendemain. Il n'écrit que dans `buddybudget.device`.
 */
function afficherBandeauRappel() {
  const appareil = lireAppareil();
  if (!afficherRappel(appareil, new Date(), aDesDonnees(etat))) return;
  const bandeau = document.createElement("aside");
  bandeau.className = "rappel";
  bandeau.setAttribute("role", "status");
  bandeau.innerHTML = `
    <p>${
      appareil.derniereSauvegarde
        ? "Les données ont changé depuis la dernière Sauvegarde."
        : "Aucune Sauvegarde n'a encore été faite."
    } Pensez à en faire une.</p>
    <div class="rappel-actions">
      <button class="primary" id="rappel-sauvegarder">Sauvegarder…</button>
      <button class="icone" id="rappel-fermer" aria-label="Fermer jusqu'à demain" title="Fermer jusqu'à demain">✕</button>
    </div>`;
  bandeau.querySelector("#rappel-sauvegarder")!.addEventListener("click", () => {
    ecran = "sauvegarde";
    render();
  });
  bandeau.querySelector("#rappel-fermer")!.addEventListener("click", () => {
    fermerRappel(new Date());
    render();
  });
  app.prepend(bandeau);
}

// ---------- démarrage ----------

// Sans invite, à chaque lancement, même sur l'écran d'erreur : protège ce qui est stocké.
const demandePersistance = assurerStockagePersistant();

// Au lancement : erreur (rien d'autre ne démarre, aucune écriture possible sur
// des données qu'on ne sait pas lire), parcours de migration (jamais de
// migration silencieuse : rien ne s'écrit, pas même le Taux, avant « Mettre à
// jour »), ou l'app.
appliquer(charger());
render();
refreshRate();
window.addEventListener("online", refreshRate);
// Un autre onglet a écrit : relire plutôt que d'écraser plus tard.
window.addEventListener("storage", (e) => {
  if (e.key === null || e.key === "buddybudget.data" || e.key === "buddybudget.trip") verifierAilleurs();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  const quoi = aChangeAilleurs();
  if (quoi) surChangement(quoi);
  else render();
  refreshRate();
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js");
}
