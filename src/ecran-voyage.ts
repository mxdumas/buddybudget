// Onglet Voyage : l'écran du Voyage actif (nom modifiable), ou l'état vide et
// la création d'un Voyage (BUD.18 : nom, dates, devise étrangère, prélèvement
// sur le Budget courant et apport, Taux). « Budget initial : prélèvement +
// apport » se modifie depuis l'écran du Voyage actif. « Terminer le voyage »
// (BUD.16) archive le Voyage et renvoie sa Balance. Une Recharge vient de
// l'extérieur ou du Budget courant (BUD.19), avec la Balance qui en résultera.
// « Supprimer le voyage » (BUD.20) l'efface, avec ses Transferts, sans l'archiver.
//
// Les changements passent par les opérations pures de `operations.ts`, que
// `appliquer` calcule sur l'état courant au moment de l'enregistrement (jamais
// sur celui de l'ouverture du dialogue : un Taux récupéré entre-temps reste).
// Un dialogue fait `preventDefault()`, ne se ferme qu'en cas de succès et dit
// pourquoi une saisie est refusée.

import { auCentimeSur } from "./argent";
import { fmtDate, LIBELLES_ENTREE, money, parseAmount, todayYmd } from "./affichage";
import { budgetInitial, summarize, toLocal } from "./budget";
import {
  balanceApresPrelevement,
  balanceApresRecharge,
  balanceBudget,
  balanceDisponible,
  balanceHorsRecharge,
} from "./courant";
import { htmlBalanceBudget } from "./ecran-budget";
import {
  DEVISES_ETRANGERES,
  LOCAL,
  type Currency,
  type EntreeVoyage,
  type EtatV2,
  type SourceRecharge,
  type Voyage,
} from "./format";
import { esc } from "./html";
import { dateSaisie, jourDuChamp } from "./jour";
import {
  ajouterEntreeVoyage,
  balanceDeFin,
  creerVoyage,
  modifierEntreeVoyage,
  modifierFinancement,
  modifierTaux,
  renommerVoyage,
  supprimerEntreeVoyage,
  supprimerVoyage,
  terminerVoyage,
  type Operation,
  type SortDeficit,
} from "./operations";
import { type Issue } from "./partage";
import { fetchRate } from "./rates";
import { brancherSauverAvant, htmlSauverAvant } from "./sauver-avant";

export interface ContexteVoyage {
  /** Où dessiner le contenu de l'onglet. */
  zone: HTMLElement;
  dialog: HTMLDialogElement;
  etat: EtatV2;
  online: boolean;
  /**
   * Calcule l'opération sur l'état courant, ferme le dialogue, écrit et
   * redessine. Une saisie refusée lève son erreur : rien n'est écrit. Rend
   * vrai si l'écriture a réussi.
   */
  appliquer: (operation: Operation) => boolean;
  /** Redessine sans écrire. */
  redessiner: () => void;
  /** Comme `appliquer`, pour la fin du Voyage : force le Rappel et revient à l'onglet Budget. */
  terminer: (operation: Operation) => void;
  /** Comme `appliquer`, pour la suppression du Voyage : revient à l'onglet Budget. */
  supprimer: (operation: Operation) => void;
  /** Le geste Sauvegarder de l'écran ⚙ (« Sauvegarder d'abord »), à appeler dans le geste du parent. */
  sauvegarder: () => Promise<Issue | undefined>;
  sauvegardeEnCours: () => boolean;
}

/** Le formulaire de création est ouvert (état d'écran, jamais stocké). */
let creationOuverte = false;

/**
 * Brouillon du formulaire de création, en mémoire seulement : un nouveau rendu
 * (retour sur l'onglet, Taux récupéré en fond…) le réinjecte au lieu d'effacer
 * la saisie. Effacé à la création réussie, à l'annulation, ou quand un Voyage
 * est actif.
 */
interface Brouillon {
  champs: Record<string, string>;
  /** Le Taux affiché vient de la récupération (sinon, saisi ou vide). */
  recupere: boolean;
  /** Le parent a tapé le Taux : aucune réponse en cours ne l'écrase. */
  saisiMain: boolean;
}
let brouillon: Brouillon | null = null;

/**
 * Le dernier état dessiné. Un dialogue d'entrée ouvert peut survivre à un
 * rendu (Taux récupéré en fond, écrit pendant la saisie) : son aperçu lit
 * l'état ici, jamais celui de son ouverture. (L'opération, elle, reçoit
 * l'état courant de `appliquer`.)
 */
let etatRendu: EtatV2 | null = null;
/** Recalcule l'aperçu du dialogue ouvert après un rendu (`null` : rien à recalculer). */
let rafraichirDialogue: (() => void) | null = null;

export function renderVoyage(ctx: ContexteVoyage): void {
  etatRendu = ctx.etat;
  const t = ctx.etat.trip;
  if (t) brouillon = null;
  if (t) renderActif(ctx, t);
  else if (creationOuverte) renderCreation(ctx);
  else renderVide(ctx);
  if (ctx.dialog.open) rafraichirDialogue?.();
}

// ---------- sans Voyage actif ----------

function renderVide(ctx: ContexteVoyage) {
  ctx.zone.innerHTML = `
    <section class="card stack vide">
      <h2>Aucun voyage en cours</h2>
      <p class="hint">Un Voyage se suit à part du Budget courant, dans sa devise étrangère.</p>
      <button class="primary" id="creer-voyage">Créer un voyage</button>
    </section>
    ${htmlBalanceBudget(ctx.etat, "Balance du Budget courant")}`;
  ctx.zone.querySelector("#creer-voyage")!.addEventListener("click", () => {
    creationOuverte = true;
    ctx.redessiner();
  });
}

/**
 * Champs Prélèvement et Apport, la Balance disponible, le Budget initial
 * calculé en direct et l'avertissement de prélèvement excessif. Partagés par
 * la création et par « Modifier » le financement.
 */
function htmlFinancement(etat: EtatV2, f: { prelevement: number; apport: number }): string {
  return `
    <label>Prélèvement sur le Budget courant (${esc(LOCAL)})
      <input type="number" name="withdrawal" inputmode="decimal" step="0.01" min="0" required value="${esc(f.prelevement)}" />
      <span class="hint" id="balance-disponible">Balance disponible : ${money(balanceDisponible(etat), LOCAL)}</span>
    </label>
    <p class="avertissement" id="avertissement-prelevement" hidden></p>
    <label>Apport extérieur (${esc(LOCAL)})
      <input type="number" name="contribution" inputmode="decimal" step="0.01" min="0" required value="${esc(f.apport)}" />
    </label>
    <p class="budget-initial">Budget initial : <strong id="budget-initial-direct"></strong></p>`;
}

/** Lit prélèvement et apport ; un champ vide vaut 0. */
function lireFinancement(form: HTMLFormElement): { prelevement: number; apport: number } {
  const f = new FormData(form);
  return { prelevement: parseAmount(f.get("withdrawal")), apport: parseAmount(f.get("contribution")) };
}

/** Met à jour le Budget initial et l'avertissement à chaque frappe. */
function brancherFinancement(etat: EtatV2, form: HTMLFormElement): void {
  const total = form.querySelector("#budget-initial-direct")!;
  const avert = form.querySelector<HTMLElement>("#avertissement-prelevement")!;
  const maj = () => {
    const { prelevement, apport } = lireFinancement(form);
    const ok = Number.isFinite(prelevement) && Number.isFinite(apport);
    total.innerHTML = ok ? money(prelevement + apport, LOCAL) : "—";
    const apres = balanceApresPrelevement(etat, prelevement);
    // Prélever plus que la Balance est permis : on annonce la Balance qui en résultera, sans bloquer.
    const excessif = Number.isFinite(prelevement) && prelevement > 0 && auCentimeSur(apres) < 0;
    avert.hidden = !excessif;
    avert.innerHTML = excessif
      ? `Ce prélèvement dépasse la Balance du Budget courant, qui passera à ${money(apres, LOCAL)}.`
      : "";
  };
  form.addEventListener("input", maj);
  maj();
}

function renderCreation(ctx: ContexteVoyage) {
  const today = todayYmd();
  const options = DEVISES_ETRANGERES.map((c) => `<option>${esc(c)}</option>`).join("");
  ctx.zone.innerHTML = `
    <form id="creation" class="card stack">
      <h2>Nouveau voyage</h2>
      <label>Nom<input type="text" name="name" maxlength="40" required placeholder="Paris" /></label>
      <div class="row">
        <label>Départ<input type="date" name="start" value="${esc(today)}" required /></label>
        <label>Retour<input type="date" name="end" value="${esc(today)}" required /></label>
      </div>
      <label>Devise étrangère<select name="foreign">${options}</select></label>
      ${htmlFinancement(ctx.etat, { prelevement: 0, apport: 0 })}
      <label><span>Taux : 1 ${esc(LOCAL)} = ? <span id="rate-to">${esc(DEVISES_ETRANGERES[0])}</span></span>
        <input type="number" name="rate" inputmode="decimal" step="any" required />
      </label>
      <p class="hint" id="rate-hint">Récupération du taux…</p>
      <div class="actions">
        <button type="button" id="annuler-creation">Annuler</button>
        <button class="primary" type="submit">Créer</button>
      </div>
    </form>`;

  const form = ctx.zone.querySelector<HTMLFormElement>("#creation")!;
  const foreign = form.elements.namedItem("foreign") as HTMLSelectElement;
  const rate = form.elements.namedItem("rate") as HTMLInputElement;
  const hint = form.querySelector("#rate-hint")!;
  let recupere = false;
  let saisiMain = false;
  /** Jeton de la dernière demande de Taux : une réponse périmée ne s'applique pas. */
  let jeton = 0;

  const sauverBrouillon = () => {
    if (!form.isConnected) return; // ancien formulaire, remplacé par un nouveau rendu
    const champs: Record<string, string> = {};
    for (const [k, v] of new FormData(form)) champs[k] = String(v);
    brouillon = { champs, recupere, saisiMain };
  };

  // Réinjecte le brouillon avant de brancher le calcul en direct.
  if (brouillon) {
    for (const [k, v] of Object.entries(brouillon.champs)) {
      const el = form.elements.namedItem(k);
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.value = v;
    }
    ({ recupere, saisiMain } = brouillon);
  }
  brancherFinancement(ctx.etat, form);

  const montrerDevise = () => (form.querySelector("#rate-to")!.textContent = foreign.value);
  /** Nouvelle devise : le Taux de l'ancienne ne vaut plus. Champ vidé (`required` bloque la création) puis récupéré. */
  const updateRate = async () => {
    const devise = foreign.value as Currency;
    const mien = ++jeton;
    montrerDevise();
    rate.value = "";
    recupere = false;
    saisiMain = false;
    sauverBrouillon();
    hint.textContent = "Récupération du taux…";
    try {
      const v = await fetchRate(LOCAL, devise);
      if (mien !== jeton || saisiMain || !form.isConnected) return; // périmée, ou le parent a tapé
      rate.value = String(v);
      recupere = true;
      hint.textContent = "Taux du jour récupéré. Tu peux le modifier.";
    } catch {
      if (mien !== jeton || saisiMain || !form.isConnected) return;
      recupere = false;
      hint.textContent = "Pas de réseau : saisis le taux à la main.";
    }
    sauverBrouillon();
  };
  foreign.addEventListener("change", updateRate);
  rate.addEventListener("input", () => {
    recupere = false;
    saisiMain = true;
    hint.textContent = "Taux saisi à la main.";
  });
  form.addEventListener("input", sauverBrouillon);
  form.addEventListener("change", sauverBrouillon);

  montrerDevise();
  if (saisiMain) hint.textContent = "Taux saisi à la main.";
  else if (recupere && rate.value) hint.textContent = "Taux du jour récupéré. Tu peux le modifier.";
  else updateRate();

  form.querySelector("#annuler-creation")!.addEventListener("click", () => {
    creationOuverte = false;
    brouillon = null;
    ctx.redessiner();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const saisie = {
      id: crypto.randomUUID(),
      nom: String(f.get("name") ?? ""),
      start: String(f.get("start") ?? ""),
      end: String(f.get("end") ?? ""),
      foreign: foreign.value as Currency,
      ...lireFinancement(form),
      rate: { value: parseAmount(f.get("rate")), manual: !recupere },
      maintenant: new Date(),
    };
    let ecrit: boolean;
    try {
      ecrit = ctx.appliquer((etat) => creerVoyage(etat, saisie));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Saisie invalide.");
      return;
    }
    // Écriture échouée (stockage relu) : le formulaire et son brouillon restent.
    if (!ecrit) return;
    creationOuverte = false;
    brouillon = null;
  });
}

// ---------- Voyage actif ----------

function renderActif(ctx: ContexteVoyage, t: Voyage) {
  const s = summarize(t, todayYmd());
  const rate = t.rate.value;
  const both = (local: number) => `${money(local * rate, t.foreign)} <small>${money(local, LOCAL)}</small>`;
  // Rouge si l'un des deux montants affichés (devise étrangère ou CAD) est
  // négatif après l'arrondi d'affichage au centime : −0,004 $ s'affiche 0,00 $
  // et n'est pas rouge, mais un montant qui montre un signe moins l'est toujours.
  const neg = auCentimeSur(s.balanceLocal) < 0 || auCentimeSur(s.balanceForeign) < 0;

  let perDay = "";
  if (s.phase === "after") {
    perDay = `<p class="label">Retour passé. ${neg ? "Dépassement" : "Reste"} : ${money(Math.abs(s.balanceLocal), LOCAL)}</p>`;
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

  const entries = [...t.entries].reverse().sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
  const list = entries.length
    ? entries
        .map((e) => {
          const sign = e.kind === "purchase" ? "−" : "+";
          const other = e.currency === LOCAL ? t.foreign : LOCAL;
          const otherAmount = e.currency === LOCAL ? e.amount * e.rate : toLocal(e);
          const source =
            e.kind === "topup" ? ` · ${e.source === "budget" ? "du Budget courant" : "extérieur"}` : "";
          return `
          <li class="entry ${esc(e.kind)}" data-id="${esc(e.id)}">
            <div>
              <span class="note">${esc(e.note) || (e.kind === "purchase" ? "Achat" : "Recharge")}</span>
              <span class="hint">${fmtDate(e.date)}${esc(source)}</span>
            </div>
            <div class="amt">
              <span>${sign} ${money(e.amount, e.currency)}</span>
              ${e.currency !== other ? `<span class="hint">${money(otherAmount, other)}</span>` : ""}
            </div>
          </li>`;
        })
        .join("")
    : `<li class="empty">Aucune dépense pour l'instant.</li>`;

  ctx.zone.innerHTML = `
    <section class="voyage-entete">
      <button class="lien nom-voyage" id="renommer" aria-label="Renommer le voyage" title="Renommer">
        <h2>${esc(t.name)}</h2><span aria-hidden="true">✎</span>
      </button>
      <span class="hint">${fmtDate(t.start)} → ${fmtDate(t.end)}</span>
    </section>
    <section class="card balance ${neg ? "neg" : ""}">
      <span class="label">Balance</span>
      <div class="big">${money(s.balanceForeign, t.foreign)}</div>
      <div class="sub">${money(s.balanceLocal, LOCAL)}</div>
      ${perDay}
    </section>
    <section class="card rate" id="financement">
      <div>
        <span class="label">Budget initial</span>
        <strong>${money(budgetInitial(t), LOCAL)}</strong>
        <span class="hint">Prélèvement ${money(t.withdrawal, LOCAL)} + apport ${money(t.contribution, LOCAL)}</span>
      </div>
      <button id="modifier-financement">Modifier</button>
    </section>
    <div class="actions">
      <button class="primary" id="add-purchase">+ Achat</button>
      <button id="add-topup">+ Recharge</button>
    </div>
    <ul class="card list">${list}</ul>
    <section class="card rate">
      <div>
        <span class="label">Taux</span>
        <strong>1 ${esc(LOCAL)} = ${esc(rate.toFixed(4))} ${esc(t.foreign)}</strong>
        <span class="hint">${t.rate.manual ? "Saisi à la main" : "Récupéré"} le ${fmtDate(t.rate.fetchedAt, true)}${ctx.online ? "" : " · hors-ligne"}</span>
      </div>
      <button id="edit-rate">Modifier</button>
    </section>
    <button id="terminer">Terminer le voyage</button>
    <button class="danger" id="supprimer-voyage">Supprimer le voyage</button>`;

  const z = ctx.zone;
  z.querySelector("#renommer")!.addEventListener("click", () => openRename(ctx, t));
  z.querySelector("#add-purchase")!.addEventListener("click", () => openEntry(ctx, t, "purchase"));
  z.querySelector("#add-topup")!.addEventListener("click", () => openEntry(ctx, t, "topup"));
  z.querySelector("#edit-rate")!.addEventListener("click", () => openRate(ctx, t));
  z.querySelector("#modifier-financement")!.addEventListener("click", () => ouvrirFinancement(ctx, t));
  z.querySelector("#terminer")!.addEventListener("click", () => ouvrirTerminer(ctx, t));
  z.querySelector("#supprimer-voyage")!.addEventListener("click", () => ouvrirSupprimer(ctx, t));
  z.querySelectorAll<HTMLElement>(".entry").forEach((li) =>
    li.addEventListener("click", () => {
      const e = t.entries.find((x) => x.id === li.dataset.id);
      if (e) openEntry(ctx, t, e.kind, e);
    }),
  );
}

// ---------- dialogues ----------

function openRename(ctx: ContexteVoyage, t: Voyage) {
  const { dialog } = ctx;
  dialog.innerHTML = `
    <form class="stack" id="form-nom">
      <h2>Nom du voyage</h2>
      <label>Nom<input type="text" name="name" maxlength="40" required value="${esc(t.name)}" /></label>
      <div class="actions">
        <button type="button" id="cancel">Annuler</button>
        <button class="primary" type="submit">Enregistrer</button>
      </div>
    </form>`;
  const form = dialog.querySelector<HTMLFormElement>("#form-nom")!;
  dialog.querySelector("#cancel")!.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const name = String(new FormData(form).get("name") ?? "");
    if (name.trim() === t.name) return dialog.close(); // rien à écrire
    tenter(ctx, (etat) => renommerVoyage(etat, name));
  });
  dialog.showModal();
  dialog.querySelector<HTMLInputElement>("input[name=name]")!.select();
}

/**
 * « Budget initial : prélèvement + apport », Modifier. Le Transfert
 * « Prélèvement » suit, à sa date d'origine (la création du Voyage).
 */
function ouvrirFinancement(ctx: ContexteVoyage, t: Voyage) {
  const { dialog } = ctx;
  dialog.innerHTML = `
    <form class="stack" id="form-financement">
      <h2>Budget initial</h2>
      ${htmlFinancement(ctx.etat, { prelevement: t.withdrawal, apport: t.contribution })}
      <p class="hint">Le Transfert « Prélèvement » du Budget courant suit, à sa date d'origine.</p>
      <div class="actions">
        <button type="button" id="cancel">Annuler</button>
        <button class="primary" type="submit">Enregistrer</button>
      </div>
    </form>`;
  const form = dialog.querySelector<HTMLFormElement>("#form-financement")!;
  brancherFinancement(ctx.etat, form);
  dialog.querySelector("#cancel")!.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const financement = lireFinancement(form);
    tenter(ctx, (etat) => modifierFinancement(etat, financement));
  });
  dialog.showModal();
  dialog.querySelector<HTMLInputElement>("input[name=withdrawal]")!.select();
}

function openEntry(ctx: ContexteVoyage, t: Voyage, kind: EntreeVoyage["kind"], existing?: EntreeVoyage) {
  const { dialog } = ctx;
  const libelle = LIBELLES_ENTREE[kind];
  const cur = existing?.currency ?? (kind === "purchase" ? t.foreign : LOCAL);
  const currencies = [t.foreign, LOCAL].filter((c, i, a) => a.indexOf(c) === i);
  dialog.innerHTML = `
    <form class="stack" id="form-entree">
      <h2>${esc(existing ? `Modifier ${libelle.defini}` : libelle.nom)}</h2>
      <div class="row amount-row">
        <label>Montant<input type="number" name="amount" inputmode="decimal" step="0.01" min="0.01" required value="${esc(existing?.amount ?? "")}" /></label>
        <label>Devise<select name="currency">${currencies.map((c) => `<option ${c === cur ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      </div>
      <label>Note (facultatif)<input type="text" name="note" maxlength="80" value="${esc(existing?.note ?? "")}" /></label>
      <label>Date<input type="date" name="date" required value="${esc(existing ? jourDuChamp(existing.date) : todayYmd())}" /></label>
      ${kind === "topup" ? htmlSource(ctx.etat, existing) : ""}
      <div class="actions">
        ${existing ? `<button type="button" class="danger" id="del">Supprimer</button>` : ""}
        <button type="button" id="cancel">Annuler</button>
        <button class="primary" type="submit">Enregistrer</button>
      </div>
    </form>`;
  const form = dialog.querySelector<HTMLFormElement>("#form-entree")!;
  const etatActuel = () => etatRendu ?? ctx.etat;
  if (kind === "topup") brancherSource(etatActuel, dialog, form, existing);
  dialog.querySelector("#cancel")!.addEventListener("click", () => dialog.close());
  dialog.querySelector("#del")?.addEventListener("click", () => {
    if (!existing || !confirm(`Supprimer ${libelle.demonstratif} ?`)) return;
    tenter(ctx, (etat) => supprimerEntreeVoyage(etat, existing.id));
  });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    tenter(ctx, (etat) => {
      const amount = parseAmount(f.get("amount"));
      if (!(amount > 0)) throw new Error("Le montant doit être plus grand que zéro.");
      let date: string;
      try {
        // Aujourd'hui par défaut ; un jour inchangé garde l'instant d'origine.
        date = dateSaisie(String(f.get("date") ?? ""), existing?.date);
      } catch {
        throw new Error("Date invalide.");
      }
      const saisie = {
        amount,
        currency: String(f.get("currency")) as Currency,
        note: String(f.get("note") ?? ""),
        date,
        ...(kind === "topup" ? { source: lireSource(form) } : {}),
      };
      return existing
        ? modifierEntreeVoyage(etat, existing.id, saisie)
        : ajouterEntreeVoyage(etat, { id: crypto.randomUUID(), kind, ...saisie });
    });
  });
  dialog.showModal();
  dialog.querySelector<HTMLInputElement>("input[name=amount]")!.focus();
}

/**
 * La source d'une Recharge : « Extérieur » (par défaut) ou « Budget courant »,
 * avec la Balance du Budget courant dans laquelle on puiserait (sans le
 * Transfert de cette Recharge, si on la modifie).
 */
function htmlSource(etat: EtatV2, existing?: EntreeVoyage): string {
  const source: SourceRecharge = existing?.source ?? "exterieur";
  const option = (valeur: SourceRecharge, titre: string, detail: string) => `
    <label class="option"><input type="radio" name="source" value="${esc(valeur)}" ${source === valeur ? "checked" : ""} />
      <span><strong>${esc(titre)}</strong><span class="hint">${detail}</span></span>
    </label>`;
  return `
    <fieldset class="choix stack serre">
      <legend>Source</legend>
      ${option("exterieur", "Extérieur", "Un ajout d'argent, sans toucher au Budget courant.")}
      ${option(
        "budget",
        "Budget courant",
        `<span id="balance-courant">Balance du Budget courant : ${money(balanceHorsRecharge(etat, existing?.id), LOCAL)}</span>`,
      )}
    </fieldset>
    <p class="hint" id="apres-recharge" hidden></p>`;
}

const lireSource = (form: HTMLFormElement): SourceRecharge =>
  new FormData(form).get("source") === "budget" ? "budget" : "exterieur";

/**
 * Avec « Budget courant » : la Balance qui en résultera, convertie au Taux de
 * la Recharge (courant pour une nouvelle, figé pour une modifiée). Négative,
 * elle s'annonce en avertissement, sans bloquer, comme pour le prélèvement.
 * Recalculée à chaque saisie et à chaque rendu tant que le dialogue est
 * ouvert : un Taux récupéré entre-temps est pris en compte.
 */
function brancherSource(
  etatActuel: () => EtatV2,
  dialog: HTMLDialogElement,
  form: HTMLFormElement,
  existing?: EntreeVoyage,
): void {
  const apres = form.querySelector<HTMLElement>("#apres-recharge")!;
  const courant = form.querySelector<HTMLElement>("#balance-courant")!;
  const maj = () => {
    if (!form.isConnected) return;
    const etat = etatActuel();
    const f = new FormData(form);
    courant.innerHTML = `Balance du Budget courant : ${money(balanceHorsRecharge(etat, existing?.id), LOCAL)}`;
    const b = balanceApresRecharge(etat, {
      amount: parseAmount(f.get("amount")),
      currency: String(f.get("currency")) as Currency,
      entreeId: existing?.id,
    });
    const visible = lireSource(form) === "budget" && Number.isFinite(b);
    apres.hidden = !visible;
    apres.className = visible && auCentimeSur(b) < 0 ? "avertissement" : "hint";
    apres.innerHTML = visible ? `Le Budget courant passera à ${money(b, LOCAL)}.` : "";
  };
  form.addEventListener("input", maj);
  form.addEventListener("change", maj);
  rafraichirDialogue = maj;
  dialog.addEventListener("close", () => rafraichirDialogue === maj && (rafraichirDialogue = null), { once: true });
  maj();
}

/**
 * Applique une opération (`appliquer` par défaut) ; une saisie refusée laisse
 * le dialogue ouvert, avec la saisie, et n'écrit rien.
 */
function tenter(ctx: ContexteVoyage, operation: Operation, appliquer: (op: Operation) => unknown = ctx.appliquer): void {
  try {
    appliquer(operation);
  } catch (e) {
    alert(e instanceof Error ? e.message : "Saisie invalide.");
  }
}

/**
 * L'opération d'un dialogue qui vise le Voyage `t` (terminer, supprimer) ne
 * s'applique qu'à ce Voyage-là, même si l'état a changé depuis l'ouverture.
 */
function surLeVoyage(t: Voyage, operation: Operation): Operation {
  return (etat) => {
    if (etat.trip?.id !== t.id) throw new Error("Le voyage a changé entre-temps : rien n'a été fait.");
    return operation(etat);
  };
}

function openRate(ctx: ContexteVoyage, t: Voyage) {
  const { dialog } = ctx;
  dialog.innerHTML = `
    <form class="stack" id="form-taux">
      <h2>Taux de change</h2>
      <label>1 ${esc(LOCAL)} = ? ${esc(t.foreign)}
        <input type="number" name="rate" inputmode="decimal" step="any" required value="${esc(t.rate.value)}" />
      </label>
      <p class="hint">Le nouveau taux s'applique aux prochaines entrées. Les entrées déjà saisies gardent leur taux.</p>
      <div class="actions">
        <button type="button" id="fetch">Récupérer</button>
        <button type="button" id="cancel">Annuler</button>
        <button class="primary" type="submit">Enregistrer</button>
      </div>
    </form>`;
  const form = dialog.querySelector<HTMLFormElement>("#form-taux")!;
  const input = form.elements.namedItem("rate") as HTMLInputElement;
  /** La valeur du champ vient de « Récupérer » et n'a pas été retouchée : `manual: false`. */
  let recupere = false;
  /**
   * Le parent a tapé ou récupéré une valeur. Sinon, enregistrer ferme sans
   * rien écrire : un Taux récupéré en fond pendant que le dialogue est ouvert
   * n'est pas remplacé par l'ancien, affiché à l'ouverture.
   */
  let touche = false;
  input.addEventListener("input", () => {
    recupere = false;
    touche = true;
  });
  dialog.querySelector("#cancel")!.addEventListener("click", () => dialog.close());
  dialog.querySelector("#fetch")!.addEventListener("click", async () => {
    try {
      input.value = String(await fetchRate(LOCAL, t.foreign));
      recupere = true;
      touche = true;
    } catch {
      alert("Pas de réseau.");
    }
  });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (!touche) return dialog.close();
    const taux = { value: parseAmount(input.value), manual: !recupere, maintenant: new Date() };
    tenter(ctx, (etat) => modifierTaux(etat, taux));
  });
  dialog.showModal();
}

// ---------- Terminer le voyage ----------

/** « avant → après » de la Balance du Budget courant, telle que la fin la laisserait. */
function avantApres(ctx: ContexteVoyage, sort?: SortDeficit): string {
  const avant = balanceBudget(ctx.etat);
  const apres = balanceBudget(terminerVoyage(ctx.etat, { maintenant: new Date(), sort }));
  return `${money(avant, LOCAL)} → <strong>${money(apres, LOCAL)}</strong>`;
}

/**
 * La Balance du Voyage en CAD, au Taux de chaque entrée, arrondie au centime :
 * le montant même du Transfert. Positive ou nulle, elle revient au Budget
 * courant ; négative, le parent choisit (aucun choix par défaut).
 */
function ouvrirTerminer(ctx: ContexteVoyage, t: Voyage) {
  const { dialog } = ctx;
  const balance = balanceDeFin(ctx.etat);
  const deficit = balance < 0;
  const budgetAvant = money(balanceBudget(ctx.etat), LOCAL);
  dialog.innerHTML = `
    <form class="stack" id="form-terminer">
      <h2>Terminer « ${esc(t.name)} » ?</h2>
      <div class="balance ${deficit ? "neg" : ""}">
        <span class="label">Balance du voyage</span>
        <div class="big" id="balance-fin">${money(balance, LOCAL)}</div>
        <span class="hint">En ${esc(LOCAL)}, au taux de chaque entrée.</span>
      </div>
      ${
        deficit
          ? `<fieldset class="choix stack serre">
              <legend>Que faire du déficit ?</legend>
              <label class="option"><input type="radio" name="sort" value="deficit-reporte" required />
                <span><strong>Reporter le déficit sur le Budget courant</strong>
                <span class="hint">Budget courant : ${avantApres(ctx, "deficit-reporte")}</span></span>
              </label>
              <label class="option"><input type="radio" name="sort" value="deficit-laisse" />
                <span><strong>Le laisser au voyage</strong>
                <span class="hint">Le Budget courant ne bouge pas : ${budgetAvant}</span></span>
              </label>
            </fieldset>`
          : `<p>Elle revient au Budget courant.</p>
            <p class="hint">Budget courant : ${avantApres(ctx)}</p>`
      }
      <p class="hint">Le voyage sera archivé, en lecture seule : il ne pourra plus être modifié ni rouvert.</p>
      <div class="actions">
        <button type="button" id="annuler">Annuler</button>
        <button class="primary" type="submit" id="confirmer-fin" ${deficit ? "disabled" : ""}>Terminer</button>
      </div>
    </form>`;
  const form = dialog.querySelector<HTMLFormElement>("#form-terminer")!;
  const confirmer = dialog.querySelector<HTMLButtonElement>("#confirmer-fin")!;
  const sortChoisi = () => (new FormData(form).get("sort") ?? undefined) as SortDeficit | undefined;
  dialog.querySelector("#annuler")!.addEventListener("click", () => dialog.close());
  form.addEventListener("change", () => (confirmer.disabled = deficit && !sortChoisi()));
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const options = { maintenant: new Date(), sort: deficit ? sortChoisi() : undefined };
    tenter(ctx, surLeVoyage(t, (etat) => terminerVoyage(etat, options)), ctx.terminer);
  });
  dialog.showModal();
}

// ---------- Supprimer le voyage ----------

/** « 3 entrées seront supprimées avec lui. » */
const nombreEntrees = (n: number) =>
  n === 0
    ? "Il n'a aucune entrée."
    : n === 1
      ? "1 entrée (Achat ou Recharge) sera supprimée avec lui."
      : `${n} entrées (Achats et Recharges) seront supprimées avec lui.`;

/**
 * Supprime le Voyage actif, créé par erreur ou pour un essai. La confirmation
 * donne le nombre d'entrées, dit qu'il ne va pas dans les Archives, montre la
 * Balance du Budget courant avant → après (ses Transferts disparaissent) et
 * propose une Sauvegarde d'abord.
 */
function ouvrirSupprimer(ctx: ContexteVoyage, t: Voyage) {
  const { dialog } = ctx;
  const avant = balanceBudget(ctx.etat);
  const apres = balanceBudget(supprimerVoyage(ctx.etat));
  dialog.innerHTML = `
    <form class="stack" id="form-supprimer">
      <h2>Supprimer « ${esc(t.name)} » ?</h2>
      <p id="nombre-entrees">${esc(nombreEntrees(t.entries.length))}</p>
      <p>Il ne va pas dans les Archives : il disparaît, avec ses Transferts (prélèvement, Recharges puisées dans le Budget courant).</p>
      <p class="hint" id="budget-avant-apres">Budget courant : ${money(avant, LOCAL)} → <strong>${money(apres, LOCAL)}</strong></p>
      <p class="avertissement">Cette suppression est définitive.</p>
      ${htmlSauverAvant("Facultatif : une Sauvegarde des données actuelles, ce voyage compris.")}
      <div class="actions">
        <button type="button" id="annuler">Annuler</button>
        <button class="primary danger-plein" type="submit" id="confirmer-suppression">Supprimer</button>
      </div>
    </form>`;
  const form = dialog.querySelector<HTMLFormElement>("#form-supprimer")!;
  const confirmer = dialog.querySelector<HTMLButtonElement>("#confirmer-suppression")!;
  dialog.querySelector("#annuler")!.addEventListener("click", () => dialog.close());
  brancherSauverAvant(dialog, confirmer, ctx.sauvegarder, ctx.sauvegardeEnCours);
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    tenter(ctx, surLeVoyage(t, supprimerVoyage), ctx.supprimer);
  });
  dialog.showModal();
}
