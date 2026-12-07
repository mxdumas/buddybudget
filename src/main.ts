import "./style.css";
import { CURRENCIES, summarize, toLocal, type Currency, type Entry, type Trip } from "./budget";
import { esc } from "./html";
import { fetchRate, rafraichirTaux } from "./rates";
import { fermerRappel, lireAppareil, noterSauvegarde } from "./appareil";
import { jourLocal } from "./jour";
import { afficherRappel } from "./rappel";
import { assurerStockagePersistant, etatStockagePersistant, type EtatPersistance } from "./persistance";
import { fichierDeSauvegarde } from "./sauvegarde";
import { type Issue } from "./partage";
import { lignesDuResume, preparerRestauration, type Preparation } from "./restauration";
import { sauvegarder } from "./sauvegarder";
import { donneesStockees, loadTrip, restaurer, saveTrip, type ErreurChargement } from "./storage";

const app = document.querySelector<HTMLElement>("#app")!;
const dialog = document.querySelector<HTMLDialogElement>("#dialog")!;

const lecture = loadTrip();
let trip: Trip | null = lecture.ok ? lecture.etat : null;
let online = navigator.onLine;
/** L'écran ⚙ se superpose à l'écran du Voyage (ou de démarrage) jusqu'au retour. */
let ecran: "voyage" | "sauvegarde" = "voyage";
let sauvegardeEnCours = false;
/** L'app normale a démarré : faux tant que l'écran d'erreur de lecture est affiché. */
let demarree = false;

// ---------- utilitaires ----------

const todayYmd = () => jourLocal(new Date());

// `money` et `fmtDate` servent dans du HTML : leur sortie est déjà échappée.
const money = (n: number, c: Currency) =>
  esc(new Intl.NumberFormat("fr-CA", { style: "currency", currency: c }).format(n));

const fmtDate = (iso: string, withTime = false) =>
  esc(
    new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("fr-CA", {
      day: "numeric",
      month: "short",
      ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    }),
  );

const parseAmount = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));

const currencyOptions = (selected: Currency) =>
  CURRENCIES.map((c) => `<option ${c === selected ? "selected" : ""}>${esc(c)}</option>`).join("");

const boutonSauvegarde = `<button class="icone" id="ouvrir-sauvegarde" aria-label="Sauvegarde" title="Sauvegarde">⚙</button>`;

function brancherBoutonSauvegarde() {
  app.querySelector("#ouvrir-sauvegarde")!.addEventListener("click", () => {
    ecran = "sauvegarde";
    render();
  });
}

/** `automatique` : écriture faite par l'app seule (Taux récupéré en fond), qui ne compte pas comme un changement. */
function persist(origine: "parent" | "automatique" = "parent") {
  saveTrip(trip, origine);
  render();
}

// ---------- taux ----------

async function refreshRate() {
  try {
    // Garde contre une Restauration pendant l'attente : `perime` ne touche à rien.
    if ((await rafraichirTaux(() => trip)) !== "ok") return;
    online = true;
    persist("automatique");
  } catch {
    online = false;
    render();
  }
}

// ---------- écran de démarrage ----------

function renderSetup() {
  const today = todayYmd();
  app.innerHTML = `
    <header class="top"><h1>BuddyBudget</h1>${boutonSauvegarde}</header>
    <form id="setup" class="card stack">
      <h2>Nouveau voyage</h2>
      <div class="row">
        <label>Départ<input type="date" name="start" value="${esc(today)}" required /></label>
        <label>Retour<input type="date" name="end" value="${esc(today)}" required /></label>
      </div>
      <div class="row">
        <label>Devise locale<select name="local">${currencyOptions("CAD")}</select></label>
        <label>Devise étrangère<select name="foreign">${currencyOptions("EUR")}</select></label>
      </div>
      <label><span>Budget (<span id="budget-cur">CAD</span>)</span>
        <input type="number" name="budget" inputmode="decimal" step="0.01" min="0" required />
      </label>
      <label><span>Taux : 1 <span id="rate-from">CAD</span> = ? <span id="rate-to">EUR</span></span>
        <input type="number" name="rate" inputmode="decimal" step="any" min="0" required />
      </label>
      <p class="hint" id="rate-hint">Récupération du taux…</p>
      <button class="primary" type="submit">Démarrer</button>
    </form>`;

  brancherBoutonSauvegarde();
  const form = app.querySelector<HTMLFormElement>("#setup")!;
  const local = form.elements.namedItem("local") as HTMLSelectElement;
  const foreign = form.elements.namedItem("foreign") as HTMLSelectElement;
  const rate = form.elements.namedItem("rate") as HTMLInputElement;
  const hint = form.querySelector("#rate-hint")!;
  let fetched = false;

  const updateRate = async () => {
    form.querySelector("#budget-cur")!.textContent = local.value;
    form.querySelector("#rate-from")!.textContent = local.value;
    form.querySelector("#rate-to")!.textContent = foreign.value;
    hint.textContent = "Récupération du taux…";
    try {
      const v = await fetchRate(local.value as Currency, foreign.value as Currency);
      rate.value = String(v);
      fetched = true;
      hint.textContent = "Taux du jour récupéré. Tu peux le modifier.";
    } catch {
      fetched = false;
      hint.textContent = "Pas de réseau : saisis le taux à la main.";
    }
  };
  local.addEventListener("change", updateRate);
  foreign.addEventListener("change", updateRate);
  updateRate();

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const start = String(f.get("start"));
    const end = String(f.get("end"));
    if (end < start) {
      alert("La date de retour doit être après le départ.");
      return;
    }
    const value = parseAmount(f.get("rate"));
    trip = {
      start,
      end,
      initialBudget: parseAmount(f.get("budget")),
      local: local.value as Currency,
      foreign: foreign.value as Currency,
      rate: { value, fetchedAt: new Date().toISOString(), manual: !fetched },
      entries: [],
    };
    persist();
  });
}

// ---------- écran principal ----------

function renderMain(t: Trip) {
  const s = summarize(t, todayYmd());
  const rate = t.rate.value;
  const both = (local: number) =>
    `${money(local * rate, t.foreign)} <small>${money(local, t.local)}</small>`;
  const neg = s.balanceLocal < 0;

  let perDay = "";
  if (s.phase === "after") {
    perDay = `<p class="label">Voyage terminé. ${neg ? "Dépassement" : "Reste"} : ${money(Math.abs(s.balanceLocal), t.local)}</p>`;
  } else {
    const remaining = s.remainingPerDayLocal ?? 0;
    perDay = `
      <div class="perday">
        <div><span class="label">Prévu / jour</span><strong>${both(s.plannedPerDayLocal)}</strong></div>
        <div class="${remaining < s.plannedPerDayLocal ? "neg" : ""}">
          <span class="label">${s.phase === "before" ? "Dispo / jour" : "Reste / jour"}</span>
          <strong>${both(remaining)}</strong>
        </div>
      </div>
      <p class="hint">${
        s.phase === "before"
          ? `Départ le ${fmtDate(t.start)} · ${esc(s.days)} jours`
          : `${esc(s.remainingDays)} jour${s.remainingDays > 1 ? "s" : ""} restant${s.remainingDays > 1 ? "s" : ""} sur ${esc(s.days)}`
      }</p>`;
  }

  const entries = [...t.entries].sort((a, b) => b.date.localeCompare(a.date));
  const list = entries.length
    ? entries
        .map((e) => {
          const sign = e.kind === "purchase" ? "−" : "+";
          const other = e.currency === t.local ? t.foreign : t.local;
          const otherAmount = e.currency === t.local ? e.amount * e.rate : toLocal(t, e);
          return `
          <li class="entry ${esc(e.kind)}" data-id="${esc(e.id)}">
            <div>
              <span class="note">${esc(e.note) || (e.kind === "purchase" ? "Achat" : "Recharge")}</span>
              <span class="hint">${fmtDate(e.date, true)}</span>
            </div>
            <div class="amt">
              <span>${sign} ${money(e.amount, e.currency)}</span>
              ${e.currency !== other ? `<span class="hint">${money(otherAmount, other)}</span>` : ""}
            </div>
          </li>`;
        })
        .join("")
    : `<li class="empty">Aucune dépense pour l'instant.</li>`;

  app.innerHTML = `
    <header class="top">
      <h1>BuddyBudget</h1>
      <div class="top-droite">
        <span class="hint">${fmtDate(t.start)} → ${fmtDate(t.end)}</span>
        ${boutonSauvegarde}
      </div>
    </header>
    <section class="card balance ${neg ? "neg" : ""}">
      <span class="label">Balance</span>
      <div class="big">${money(s.balanceForeign, t.foreign)}</div>
      <div class="sub">${money(s.balanceLocal, t.local)}</div>
      ${perDay}
    </section>
    <div class="actions">
      <button class="primary" id="add-purchase">+ Achat</button>
      <button id="add-topup">+ Recharge</button>
    </div>
    <ul class="card list">${list}</ul>
    <section class="card rate">
      <div>
        <span class="label">Taux</span>
        <strong>1 ${esc(t.local)} = ${esc(rate.toFixed(4))} ${esc(t.foreign)}</strong>
        <span class="hint">${t.rate.manual ? "Saisi à la main" : "Récupéré"} le ${fmtDate(t.rate.fetchedAt, true)}${online ? "" : " · hors-ligne"}</span>
      </div>
      <button id="edit-rate">Modifier</button>
    </section>
    <button class="danger" id="end-trip">Terminer le voyage</button>`;

  brancherBoutonSauvegarde();
  app.querySelector("#add-purchase")!.addEventListener("click", () => openEntry(t, "purchase"));
  app.querySelector("#add-topup")!.addEventListener("click", () => openEntry(t, "topup"));
  app.querySelector("#edit-rate")!.addEventListener("click", () => openRate(t));
  app.querySelector("#end-trip")!.addEventListener("click", () => {
    if (confirm("Terminer ce voyage et effacer toutes ses données ?")) {
      trip = null;
      persist();
    }
  });
  app.querySelectorAll<HTMLElement>(".entry").forEach((li) =>
    li.addEventListener("click", () => {
      const e = t.entries.find((x) => x.id === li.dataset.id);
      if (e) openEntry(t, e.kind, e);
    }),
  );
}

// ---------- dialogues ----------

function openEntry(t: Trip, kind: Entry["kind"], existing?: Entry) {
  const label = kind === "purchase" ? "Achat" : "Recharge";
  const cur = existing?.currency ?? (kind === "purchase" ? t.foreign : t.local);
  const currencies = [t.foreign, t.local].filter((c, i, a) => a.indexOf(c) === i);
  dialog.innerHTML = `
    <form method="dialog" class="stack">
      <h2>${existing ? `Modifier ${label.toLowerCase()}` : label}</h2>
      <div class="row amount-row">
        <label>Montant<input type="number" name="amount" inputmode="decimal" step="0.01" min="0" required value="${esc(existing?.amount ?? "")}" /></label>
        <label>Devise<select name="currency">${currencies.map((c) => `<option ${c === cur ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      </div>
      <label>Note (facultatif)<input type="text" name="note" maxlength="80" value="${esc(existing?.note ?? "")}" /></label>
      <div class="actions">
        ${existing ? `<button type="button" class="danger" id="del">Supprimer</button>` : ""}
        <button type="button" id="cancel">Annuler</button>
        <button class="primary" type="submit">Enregistrer</button>
      </div>
    </form>`;
  const form = dialog.querySelector("form")!;
  dialog.querySelector("#cancel")!.addEventListener("click", () => dialog.close());
  dialog.querySelector("#del")?.addEventListener("click", () => {
    if (!existing || !confirm("Supprimer cette entrée ?")) return;
    t.entries = t.entries.filter((x) => x.id !== existing.id);
    dialog.close();
    persist();
  });
  form.addEventListener("submit", () => {
    const f = new FormData(form);
    const amount = parseAmount(f.get("amount"));
    if (!(amount > 0)) return;
    const data = {
      amount,
      currency: String(f.get("currency")) as Currency,
      note: String(f.get("note") ?? "").trim(),
    };
    if (existing) Object.assign(existing, data);
    else
      t.entries.push({
        id: crypto.randomUUID(),
        kind,
        rate: t.rate.value,
        date: new Date().toISOString(),
        ...data,
      });
    persist();
  });
  dialog.showModal();
  dialog.querySelector<HTMLInputElement>("input[name=amount]")!.focus();
}

function openRate(t: Trip) {
  dialog.innerHTML = `
    <form method="dialog" class="stack">
      <h2>Taux de change</h2>
      <label>1 ${esc(t.local)} = ? ${esc(t.foreign)}
        <input type="number" name="rate" inputmode="decimal" step="any" min="0" required value="${esc(t.rate.value)}" />
      </label>
      <p class="hint">Le nouveau taux s'applique aux prochaines entrées. Les entrées déjà saisies gardent leur taux.</p>
      <div class="actions">
        <button type="button" id="fetch">Récupérer</button>
        <button type="button" id="cancel">Annuler</button>
        <button class="primary" type="submit">Enregistrer</button>
      </div>
    </form>`;
  const form = dialog.querySelector("form")!;
  const input = form.elements.namedItem("rate") as HTMLInputElement;
  dialog.querySelector("#cancel")!.addEventListener("click", () => dialog.close());
  dialog.querySelector("#fetch")!.addEventListener("click", async () => {
    try {
      input.value = String(await fetchRate(t.local, t.foreign));
    } catch {
      alert("Pas de réseau.");
    }
  });
  form.addEventListener("submit", () => {
    const value = parseAmount(input.value);
    if (!(value > 0)) return;
    t.rate = { value, fetchedAt: new Date().toISOString(), manual: true };
    persist();
  });
  dialog.showModal();
}

// ---------- écran Sauvegarde (⚙) ----------

const lignePersistance = (etat: EtatPersistance) =>
  `Stockage persistant : ${etat === undefined ? "inconnu sur ce navigateur" : etat ? "accordé" : "non accordé"}`;

function renderSauvegarde() {
  const { derniereSauvegarde } = lireAppareil();
  app.innerHTML = `
    <header class="top"><button class="lien" id="retour">‹ Retour</button></header>
    <section class="card stack">
      <h2>Sauvegarde</h2>
      <p>Un fichier avec toutes les données de l'app, à ranger hors du téléphone (Drive, courriel…).</p>
      <button class="primary" id="sauvegarder" ${sauvegardeEnCours ? "disabled" : ""}>Sauvegarder</button>
      <p class="hint">Dernière sauvegarde : ${
        derniereSauvegarde
          ? esc(new Date(derniereSauvegarde).toLocaleString("fr-CA", { dateStyle: "long", timeStyle: "short" }))
          : "jamais"
      }</p>
    </section>
    <section class="card stack">
      <h2>Restaurer</h2>
      <p>Remplace toutes les données de l'app par celles d'un fichier de Sauvegarde.</p>
      <button id="restaurer-bouton">Restaurer…</button>
    </section>
    <p class="hint" id="persistance">Stockage persistant : …</p>`;

  app.querySelector("#retour")!.addEventListener("click", () => {
    ecran = "voyage";
    render();
  });
  app.querySelector("#sauvegarder")!.addEventListener("click", surSauvegarder);
  app.querySelector("#restaurer-bouton")!.addEventListener("click", () => choisirSauvegarde());
  // Attendre la demande du lancement, pour ne pas afficher un état qu'elle va changer.
  demandePersistance.then(etatStockagePersistant).then((etat) => {
    const ligne = app.querySelector("#persistance");
    if (ligne) ligne.textContent = lignePersistance(etat);
  });
}

/**
 * Le geste Sauvegarder, de l'écran ⚙ comme de la confirmation de Restauration.
 * À appeler directement dans le geste du parent : tout se prépare sans attendre,
 * car le partage exige le geste encore frais. `undefined` : rien n'a été envoyé.
 */
async function faireSauvegarde(): Promise<Issue | undefined> {
  if (sauvegardeEnCours) return undefined;
  const maintenant = new Date();
  let fichier: File;
  try {
    fichier = fichierDeSauvegarde(donneesStockees(), maintenant);
  } catch {
    alert("Impossible de lire les données à sauvegarder.");
    return undefined;
  }
  sauvegardeEnCours = true;
  try {
    return await sauvegarder(fichier, maintenant, noterSauvegarde);
  } finally {
    sauvegardeEnCours = false;
  }
}

async function surSauvegarder() {
  const promesse = faireSauvegarde();
  app.querySelector<HTMLButtonElement>("#sauvegarder")!.disabled = sauvegardeEnCours;
  await promesse;
  render();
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
  const { etat, resume } = preparation;
  const [date, ...contenu] = lignesDuResume(resume);
  const avertissements = [
    "Toutes les données de l'app seront remplacées par celles de ce fichier, sans fusion.",
    depuisErreur === "version-trop-recente"
      ? "Les données de ce téléphone viennent d'une version plus récente de l'app : la bonne voie est de mettre l'app à jour d'abord. Restaurer remplacera ces données plus récentes (l'app en garde une copie sur le téléphone, sous buddybudget.trip.illisible)."
      : depuisErreur
        ? "Les données illisibles de ce téléphone seront remplacées (l'app en garde une copie sur le téléphone, sous buddybudget.trip.illisible)."
        : "",
    !etat && !depuisErreur && trip ? "Le fichier ne contient aucun voyage : le voyage actuel sera effacé." : "",
  ].filter(Boolean);

  dialog.innerHTML = `
    <div class="stack">
      <h2>Restaurer cette Sauvegarde ?</h2>
      <div class="resume">
        <strong>${esc(date)}</strong>
        <ul>${contenu.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
      </div>
      ${avertissements.map((a) => `<p class="avertissement">${esc(a)}</p>`).join("")}
      ${
        depuisErreur
          ? ""
          : `<div class="stack serre">
              <button id="sauver-avant">Sauvegarder d'abord</button>
              <span class="hint" id="etat-sauver">Facultatif : une Sauvegarde des données actuelles.</span>
            </div>`
      }
      <div class="actions">
        <button id="annuler">Annuler</button>
        <button class="primary danger-plein" id="confirmer">Restaurer</button>
      </div>
    </div>`;

  const confirmer = dialog.querySelector<HTMLButtonElement>("#confirmer")!;
  dialog.querySelector("#annuler")!.addEventListener("click", () => dialog.close());
  dialog.querySelector("#sauver-avant")?.addEventListener("click", async (e) => {
    const bouton = e.currentTarget as HTMLButtonElement;
    const etatSauver = dialog.querySelector("#etat-sauver")!;
    const promesse = faireSauvegarde();
    bouton.disabled = confirmer.disabled = sauvegardeEnCours;
    let issue: Issue | undefined;
    try {
      issue = await promesse;
    } finally {
      bouton.disabled = confirmer.disabled = false;
    }
    if (issue === "partage" || issue === "telecharge") {
      bouton.disabled = true;
      etatSauver.textContent = "Sauvegarde faite.";
    } else {
      if (issue === "annule") etatSauver.textContent = "Sauvegarde annulée : rien n'a été envoyé.";
    }
  });
  confirmer.addEventListener("click", () => {
    try {
      restaurer(etat);
    } catch {
      dialog.close();
      ouvrirRefus("L'écriture a échoué : la Restauration n'a pas eu lieu.");
      return;
    }
    trip = etat; // `restaurer` a noté le changement
    ecran = "voyage";
    dialog.close();
    if (demarree) render();
    else demarrer();
  });
  dialog.showModal();
}

// ---------- écran d'erreur de lecture ----------

const MESSAGES_ERREUR: Record<ErreurChargement["type"], string> = {
  illisible: "Les données enregistrées sur ce téléphone sont illisibles.",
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

// ---------- démarrage ----------

function render() {
  if (ecran === "sauvegarde") return renderSauvegarde();
  if (trip) renderMain(trip);
  else renderSetup();
  afficherBandeauRappel();
}

// ---------- Rappel de sauvegarde ----------

/**
 * Le bandeau en haut de l'écran du Voyage et de l'écran de démarrage (pas sur
 * l'écran ⚙, où l'on sauvegarde, ni sur l'écran d'erreur de lecture). Il mène à
 * l'écran ⚙ ; ✕ le cache jusqu'au lendemain. Il n'écrit que dans `buddybudget.device`.
 */
function afficherBandeauRappel() {
  const appareil = lireAppareil();
  if (!afficherRappel(appareil, new Date(), trip !== null)) return;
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

// Sans invite, à chaque lancement, même sur l'écran d'erreur : protège ce qui est stocké.
const demandePersistance = assurerStockagePersistant();

/** L'app normale : au lancement si la lecture a réussi, ou après une Restauration depuis l'écran d'erreur. */
function demarrer() {
  demarree = true;
  render();
  refreshRate();
  window.addEventListener("online", refreshRate);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      render();
      refreshRate();
    }
  });
}

if (lecture.ok) {
  demarrer();
} else {
  // Rien d'autre ne démarre : aucune écriture possible sur des données qu'on ne sait pas lire.
  renderErreur(lecture.erreur);
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js");
}
