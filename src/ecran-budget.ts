// Onglet Budget : la Balance du Budget courant et sa liste, le Solde de départ
// en bas. (L'ajout et l'édition des entrées et du Solde de départ : BUD.15 ;
// le dialogue des Transferts : BUD.16.)

import { fmtDate, money } from "./affichage";
import { balanceBudget, lignesBudget, type LigneBudget, type Mouvement } from "./courant";
import { LOCAL, type EtatV2 } from "./format";
import { esc } from "./html";

export const LIBELLES_MOUVEMENT: Record<Mouvement, string> = {
  prelevement: "Prélèvement",
  recharge: "Recharge du voyage",
  retour: "Retour de la Balance",
  deficit: "Déficit reporté",
};

const signe = (n: number) => (n < 0 ? "−" : "+");

function ligne(l: LigneBudget): string {
  if (l.type === "entree") {
    const e = l.entree;
    return `
      <li class="entry ${esc(e.kind)}">
        <div>
          <span class="note">${esc(e.note) || (e.kind === "purchase" ? "Achat" : "Recharge")}</span>
          <span class="hint">${fmtDate(e.date, true)}</span>
        </div>
        <div class="amt"><span>${e.kind === "purchase" ? "−" : "+"} ${money(e.amount, LOCAL)}</span></div>
      </li>`;
  }
  const t = l.transfert;
  return `
    <li class="entry transfert">
      <div>
        <span class="note">⇄ ${esc(t.voyageNom)}</span>
        <span class="hint">${esc(LIBELLES_MOUVEMENT[t.mouvement])} · ${fmtDate(t.date, true)}</span>
      </div>
      <div class="amt"><span>${signe(t.montant)} ${money(Math.abs(t.montant), LOCAL)}</span></div>
    </li>`;
}

/** La Balance du Budget courant, en grand, rouge si négative. */
export function htmlBalanceBudget(etat: EtatV2, titre = "Balance"): string {
  const balance = balanceBudget(etat);
  return `
    <section class="card balance ${balance < 0 ? "neg" : ""}">
      <span class="label">${esc(titre)}</span>
      <div class="big">${money(balance, LOCAL)}</div>
    </section>`;
}

export function htmlBudget(etat: EtatV2): string {
  return `
    ${htmlBalanceBudget(etat)}
    <ul class="card list">
      ${lignesBudget(etat).map(ligne).join("")}
      <li class="entry solde-depart">
        <div><span class="note">Solde de départ</span></div>
        <div class="amt"><span>${money(etat.budget.startBalance, LOCAL)}</span></div>
      </li>
    </ul>`;
}
