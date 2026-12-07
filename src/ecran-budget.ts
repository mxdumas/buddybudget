// Onglet Budget : la Balance du Budget courant, + Achat et + Recharge, la
// liste (Achats, Recharges et Transferts, du plus récent au plus ancien), le
// Solde de départ en bas. Toucher une entrée l'ouvre pour la modifier ou la
// supprimer ; toucher le Solde de départ l'ouvre ; toucher un Transfert
// ouvre un dialogue qui renvoie à son Voyage.
//
// L'écran ne modifie jamais l'état : il passe une opération de
// `operations.ts` à `appliquer`, qui la calcule sur l'état courant au moment
// de l'enregistrement (pas sur celui de l'ouverture du dialogue) et l'écrit.

import { auCentimeSur } from "./argent";
import { fmtDate, LIBELLES_ENTREE, money, parseAmount, todayYmd } from "./affichage";
import { balanceBudget, lignesBudget, type LigneBudget, type Mouvement, type Transfert } from "./courant";
import { LOCAL, type EntreeBudget, type EtatV2 } from "./format";
import { esc } from "./html";
import { dateSaisie, jourDuChamp } from "./jour";
import {
  ajouterEntreeBudget,
  modifierEntreeBudget,
  modifierSoldeDepart,
  supprimerEntreeBudget,
  type Operation,
} from "./operations";

export interface ContexteBudget {
  zone: HTMLElement;
  dialog: HTMLDialogElement;
  etat: EtatV2;
  /**
   * Calcule l'opération sur l'état courant, ferme le dialogue, écrit et
   * redessine. Une saisie refusée lève son erreur : rien n'est écrit. Rend
   * vrai si l'écriture a réussi.
   */
  appliquer: (operation: Operation) => boolean;
  /** « Ouvrir le voyage » d'un Transfert. */
  ouvrirVoyage: (t: Transfert) => void;
}

export const LIBELLES_MOUVEMENT: Record<Mouvement, string> = {
  prelevement: "Prélèvement",
  recharge: "Recharge du voyage",
  retour: "Retour de la Balance",
  deficit: "Déficit reporté",
};

const signe = (n: number) => (n < 0 ? "−" : "+");

function ligne(l: LigneBudget, i: number): string {
  if (l.type === "entree") {
    const e = l.entree;
    return `
      <li class="entry ${esc(e.kind)}" data-entree="${esc(e.id)}">
        <div>
          <span class="note">${esc(e.note) || esc(LIBELLES_ENTREE[e.kind].nom)}</span>
          <span class="hint">${fmtDate(e.date)}</span>
        </div>
        <div class="amt"><span>${e.kind === "purchase" ? "−" : "+"} ${money(e.amount, LOCAL)}</span></div>
      </li>`;
  }
  const t = l.transfert;
  return `
    <li class="entry transfert" data-transfert="${esc(i)}">
      <div>
        <span class="note">⇄ ${esc(t.voyageNom)}</span>
        <span class="hint">${esc(LIBELLES_MOUVEMENT[t.mouvement])} · ${fmtDate(t.date)}</span>
      </div>
      <div class="amt"><span>${signe(t.montant)} ${money(Math.abs(t.montant), LOCAL)}</span></div>
    </li>`;
}

/** La Balance du Budget courant, en grand, rouge si négative. */
export function htmlBalanceBudget(etat: EtatV2, titre = "Balance"): string {
  const balance = balanceBudget(etat);
  return `
    <section class="card balance ${auCentimeSur(balance) < 0 ? "neg" : ""}">
      <span class="label">${esc(titre)}</span>
      <div class="big">${money(balance, LOCAL)}</div>
    </section>`;
}

export function renderBudget(ctx: ContexteBudget): void {
  const lignes = lignesBudget(ctx.etat);
  ctx.zone.innerHTML = `
    ${htmlBalanceBudget(ctx.etat)}
    <div class="actions">
      <button class="primary" id="ajout-achat">+ Achat</button>
      <button id="ajout-recharge">+ Recharge</button>
    </div>
    <ul class="card list">
      ${lignes.map(ligne).join("")}
      <li class="entry solde-depart" id="solde-depart">
        <div><span class="note">Solde de départ</span></div>
        <div class="amt"><span>${money(ctx.etat.budget.startBalance, LOCAL)}</span></div>
      </li>
    </ul>`;

  const z = ctx.zone;
  z.querySelector("#ajout-achat")!.addEventListener("click", () => ouvrirEntree(ctx, "purchase"));
  z.querySelector("#ajout-recharge")!.addEventListener("click", () => ouvrirEntree(ctx, "topup"));
  z.querySelector("#solde-depart")!.addEventListener("click", () => ouvrirSoldeDepart(ctx));
  z.querySelectorAll<HTMLElement>("[data-entree]").forEach((li) =>
    li.addEventListener("click", () => {
      const e = ctx.etat.budget.entries.find((x) => x.id === li.dataset.entree);
      if (e) ouvrirEntree(ctx, e.kind, e);
    }),
  );
  z.querySelectorAll<HTMLElement>("[data-transfert]").forEach((li) =>
    li.addEventListener("click", () => {
      const l = lignes[Number(li.dataset.transfert)];
      if (l?.type === "transfert") ouvrirTransfert(ctx, l.transfert);
    }),
  );
}

// ---------- dialogues ----------

/** Applique une opération ; une saisie refusée ne ferme pas le dialogue et n'écrit rien. */
function tenter(ctx: ContexteBudget, operation: Operation): void {
  try {
    ctx.appliquer(operation);
  } catch (e) {
    alert(e instanceof Error ? e.message : "Saisie invalide.");
  }
}

function ouvrirEntree(ctx: ContexteBudget, kind: EntreeBudget["kind"], existante?: EntreeBudget) {
  const { dialog } = ctx;
  const libelle = LIBELLES_ENTREE[kind];
  const jour = existante ? jourDuChamp(existante.date) : todayYmd();
  dialog.innerHTML = `
    <form class="stack" id="form-entree">
      <h2>${esc(existante ? `Modifier ${libelle.defini}` : libelle.nom)}</h2>
      <label>Montant (${esc(LOCAL)})<input type="number" name="amount" inputmode="decimal" step="0.01" min="0.01" required value="${esc(existante?.amount ?? "")}" /></label>
      <label>Note (facultatif)<input type="text" name="note" maxlength="80" value="${esc(existante?.note ?? "")}" /></label>
      <label>Date<input type="date" name="date" required value="${esc(jour)}" /></label>
      <div class="actions">
        ${existante ? `<button type="button" class="danger" id="supprimer">Supprimer</button>` : ""}
        <button type="button" id="annuler">Annuler</button>
        <button class="primary" type="submit">Enregistrer</button>
      </div>
    </form>`;
  const form = dialog.querySelector<HTMLFormElement>("#form-entree")!;
  dialog.querySelector("#annuler")!.addEventListener("click", () => dialog.close());
  dialog.querySelector("#supprimer")?.addEventListener("click", () => {
    if (!existante || !confirm(`Supprimer ${libelle.demonstratif} ?`)) return;
    tenter(ctx, (etat) => supprimerEntreeBudget(etat, existante.id));
  });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    tenter(ctx, (etat) => {
      const saisie = {
        amount: parseAmount(f.get("amount")),
        note: String(f.get("note") ?? ""),
        date: dateSaisie(String(f.get("date") ?? ""), existante?.date),
      };
      return existante
        ? modifierEntreeBudget(etat, existante.id, saisie)
        : ajouterEntreeBudget(etat, { id: crypto.randomUUID(), kind, ...saisie });
    });
  });
  dialog.showModal();
  dialog.querySelector<HTMLInputElement>("input[name=amount]")!.focus();
}

function ouvrirSoldeDepart(ctx: ContexteBudget) {
  const { dialog } = ctx;
  dialog.innerHTML = `
    <form class="stack" id="form-solde">
      <h2>Solde de départ</h2>
      <label>Montant (${esc(LOCAL)})<input type="number" name="solde" inputmode="decimal" step="0.01" required value="${esc(ctx.etat.budget.startBalance)}" /></label>
      <p class="hint">Le montant de départ du Budget courant. Il peut valoir zéro ou être négatif.</p>
      <div class="actions">
        <button type="button" id="annuler">Annuler</button>
        <button class="primary" type="submit">Enregistrer</button>
      </div>
    </form>`;
  const form = dialog.querySelector<HTMLFormElement>("#form-solde")!;
  dialog.querySelector("#annuler")!.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const texte = String(new FormData(form).get("solde") ?? "").trim();
    if (texte === "") return alert("Saisissez un montant (0 si rien).");
    const solde = parseAmount(texte);
    if (solde === ctx.etat.budget.startBalance) return dialog.close();
    tenter(ctx, (etat) => modifierSoldeDepart(etat, solde));
  });
  dialog.showModal();
  dialog.querySelector<HTMLInputElement>("input[name=solde]")!.select();
}

function ouvrirTransfert(ctx: ContexteBudget, t: Transfert) {
  const { dialog } = ctx;
  dialog.innerHTML = `
    <div class="stack">
      <h2>⇄ ${esc(t.voyageNom)}</h2>
      <p><strong>${esc(LIBELLES_MOUVEMENT[t.mouvement])}</strong> · ${signe(t.montant)} ${money(Math.abs(t.montant), LOCAL)} · ${fmtDate(t.date)}</p>
      <p class="hint">Ce Transfert suit son Voyage : il ne se modifie pas ici. ${
        t.archive
          ? "Ce Voyage est archivé : ses Transferts ne changent plus."
          : t.mouvement === "recharge"
            ? "Il suit sa Recharge, dans le Voyage : la modifier (montant, devise, date, source) ou la supprimer le met à jour."
            : "Il change avec le Voyage (prélèvement, Recharges puisées dans le Budget courant)."
      }</p>
      <div class="actions">
        <button type="button" id="fermer">Fermer</button>
        <button class="primary" type="button" id="ouvrir-voyage">Ouvrir le voyage</button>
      </div>
    </div>`;
  dialog.querySelector("#fermer")!.addEventListener("click", () => dialog.close());
  dialog.querySelector("#ouvrir-voyage")!.addEventListener("click", () => {
    dialog.close();
    ctx.ouvrirVoyage(t);
  });
  dialog.showModal();
}
